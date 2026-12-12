import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  PlusCircle,
  RefreshCw,
  Table,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  getWorkspaceAccessToken,
  signInWithGoogle,
  subscribeWorkspaceAccessToken,
} from '../lib/firebase';
import {openGooglePicker} from '../lib/googlePicker';
import {
  appendOrdersToSheet,
  createOrdersSpreadsheet,
  fetchSpreadsheetMetadata,
  listRecentSpreadsheets,
  overwriteOrdersInSheet,
  readSheetPreview,
  type RecentSpreadsheetSummary,
  type SheetPreviewData,
  type SpreadsheetMetadata,
} from '../lib/googleSheets';
import type {OrderRecord} from '../types/store';
import {GoogleSignInButton} from './GoogleSignInButton';

const SHEET_PREF_KEY = 'startup_google_sheet_pref_v1';

interface SavedSheetPreference {
  spreadsheetId: string;
  sheetTitle: string;
  autoSync: boolean;
}

function readSheetPref(): SavedSheetPreference | null {
  try {
    const raw = localStorage.getItem(SHEET_PREF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSheetPreference>;
    if (typeof parsed.spreadsheetId === 'string' && parsed.spreadsheetId) {
      return {
        spreadsheetId: parsed.spreadsheetId,
        sheetTitle: typeof parsed.sheetTitle === 'string' ? parsed.sheetTitle : '',
        autoSync: Boolean(parsed.autoSync),
      };
    }
    return null;
  } catch {
    return null;
  }
}

interface GoogleSheetsOrderSyncProps {
  orders: OrderRecord[];
  shopName: string;
}

export const GoogleSheetsOrderSync: React.FC<GoogleSheetsOrderSyncProps> = ({
  orders,
  shopName,
}) => {
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(() =>
    getWorkspaceAccessToken(),
  );
  const [authBusy, setAuthBusy] = useState(false);

  const initialPref = readSheetPref();
  const [spreadsheetIdInput, setSpreadsheetIdInput] = useState(
    initialPref?.spreadsheetId ?? '',
  );
  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState(initialPref?.sheetTitle ?? '');
  const [autoSync, setAutoSync] = useState(initialPref?.autoSync ?? false);
  const [recentSheets, setRecentSheets] = useState<RecentSpreadsheetSummary[]>([]);
  const [preview, setPreview] = useState<SheetPreviewData | null>(null);

  const [busyAction, setBusyAction] = useState<
    null | 'create' | 'pick' | 'connect' | 'append' | 'overwrite' | 'preview' | 'recent'
  >(null);
  const [notice, setNotice] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);

  const lastAutoSyncedKeyRef = useRef<string>('');

  useEffect(() => {
    return subscribeWorkspaceAccessToken((token) => {
      setWorkspaceToken(token);
      if (!token) {
        setPreview(null);
        setRecentSheets([]);
      }
    });
  }, []);

  useEffect(() => {
    try {
      if (metadata?.spreadsheetId) {
        localStorage.setItem(
          SHEET_PREF_KEY,
          JSON.stringify({
            spreadsheetId: metadata.spreadsheetId,
            sheetTitle: selectedTab,
            autoSync,
          } satisfies SavedSheetPreference),
        );
      }
    } catch {}
  }, [metadata?.spreadsheetId, selectedTab, autoSync]);

  // Auto-load spreadsheet metadata & recent list once a valid Google OAuth token is in memory
  useEffect(() => {
    if (!workspaceToken) return;
    let cancelled = false;

    const hydrate = async () => {
      try {
        const list = await listRecentSpreadsheets(workspaceToken).catch(
          () => [] as RecentSpreadsheetSummary[],
        );
        if (!cancelled) setRecentSheets(list);

        if (spreadsheetIdInput && !metadata) {
          const meta = await fetchSpreadsheetMetadata(spreadsheetIdInput, workspaceToken);
          if (cancelled) return;
          setMetadata(meta);
          const tab =
            meta.sheets.find((s) => s.title === selectedTab)?.title ??
            meta.sheets[0]?.title ??
            '';
          setSelectedTab(tab);
          if (tab) {
            const p = await readSheetPreview(meta.spreadsheetId, tab, workspaceToken).catch(
              () => null,
            );
            if (!cancelled && p) setPreview(p);
          }
        }
      } catch {
        // User can reconnect or select a different spreadsheet
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [workspaceToken]);

  // Auto-append new orders when enabled & signed in during the active session
  useEffect(() => {
    if (!autoSync || !workspaceToken || !metadata || !selectedTab || orders.length === 0) {
      return;
    }
    const orderSignature = `${metadata.spreadsheetId}:${selectedTab}:${orders
      .map((o) => o.id)
      .join(',')}`;
    if (lastAutoSyncedKeyRef.current === orderSignature) return;
    lastAutoSyncedKeyRef.current = orderSignature;

    let cancelled = false;
    appendOrdersToSheet(metadata.spreadsheetId, selectedTab, orders, workspaceToken)
      .then(async (res) => {
        if (cancelled) return;
        if (res.addedCount > 0) {
          setNotice({
            type: 'ok',
            text: `Auto-saved ${res.addedCount} new order(s) to "${metadata.title}" (${selectedTab}).`,
          });
          const p = await readSheetPreview(
            metadata.spreadsheetId,
            selectedTab,
            workspaceToken,
          ).catch(() => null);
          if (!cancelled && p) setPreview(p);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setNotice({
            type: 'err',
            text: err instanceof Error ? err.message : 'Auto-sync to Google Sheets failed.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [autoSync, workspaceToken, metadata, selectedTab, orders]);

  const handleGoogleSignIn = async () => {
    setNotice(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setNotice({
        type: 'err',
        text:
          err instanceof Error && err.message.includes('popup-closed')
            ? 'Sign-in window was closed before completing.'
            : 'Could not connect Google account. Please allow popups and try again.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const loadMetadataAndPreview = async (
    targetId: string,
    token: string,
    preferredTab?: string,
  ) => {
    const meta = await fetchSpreadsheetMetadata(targetId, token);
    setMetadata(meta);
    setSpreadsheetIdInput(meta.spreadsheetId);
    const chosenTab =
      meta.sheets.find((s) => s.title === preferredTab)?.title ?? meta.sheets[0]?.title ?? '';
    setSelectedTab(chosenTab);
    if (chosenTab) {
      const p = await readSheetPreview(meta.spreadsheetId, chosenTab, token).catch(() => null);
      setPreview(p);
    }
    return {meta, chosenTab};
  };

  const handleCreateNewSheet = async () => {
    const token = workspaceToken ?? getWorkspaceAccessToken();
    if (!token) {
      await handleGoogleSignIn();
      return;
    }
    setNotice(null);
    setBusyAction('create');
    try {
      const created = await createOrdersSpreadsheet(shopName, token);
      setMetadata(created);
      setSpreadsheetIdInput(created.spreadsheetId);
      const tab = created.sheets[0]?.title || 'Orders';
      setSelectedTab(tab);

      const p = await readSheetPreview(created.spreadsheetId, tab, token).catch(() => null);
      setPreview(p);

      setNotice({
        type: 'ok',
        text: `Created Google Sheet "${created.title}" with order columns ready.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not create Google Sheet.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePickExistingSheet = async () => {
    const token = workspaceToken ?? getWorkspaceAccessToken();
    if (!token) {
      await handleGoogleSignIn();
      return;
    }
    setNotice(null);
    setBusyAction('pick');
    try {
      const picked = await openGooglePicker(token, {
        spreadsheetsOnly: true,
        title: 'Select Google Sheet for Orders',
      });
      if (!picked?.id) return;
      const {meta, chosenTab} = await loadMetadataAndPreview(picked.id, token);
      setNotice({
        type: 'ok',
        text: `Connected "${meta.title}" (tab: ${chosenTab}).`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not select spreadsheet from Drive.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectByInput = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = workspaceToken ?? getWorkspaceAccessToken();
    if (!token) {
      await handleGoogleSignIn();
      return;
    }
    if (!spreadsheetIdInput.trim()) return;
    setNotice(null);
    setBusyAction('connect');
    try {
      const {meta, chosenTab} = await loadMetadataAndPreview(spreadsheetIdInput, token);
      setNotice({
        type: 'ok',
        text: `Connected "${meta.title}" (tab: ${chosenTab}).`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to connect spreadsheet.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTabChange = async (nextTab: string) => {
    setSelectedTab(nextTab);
    const token = workspaceToken ?? getWorkspaceAccessToken();
    if (!token || !metadata) return;
    setBusyAction('preview');
    try {
      const p = await readSheetPreview(metadata.spreadsheetId, nextTab, token);
      setPreview(p);
    } catch {
      setPreview(null);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveNewOrders = async () => {
    const token = workspaceToken ?? getWorkspaceAccessToken();
    if (!token) {
      await handleGoogleSignIn();
      return;
    }
    if (!metadata || !selectedTab) {
      setNotice({type: 'err', text: 'Connect or create a Google Sheet first.'});
      return;
    }
    setNotice(null);
    setBusyAction('append');
    try {
      const {addedCount, skippedCount} = await appendOrdersToSheet(
        metadata.spreadsheetId,
        selectedTab,
        orders,
        token,
      );
      const p = await readSheetPreview(metadata.spreadsheetId, selectedTab, token).catch(
        () => null,
      );
      if (p) setPreview(p);

      if (addedCount > 0) {
        setNotice({
          type: 'ok',
          text: `Saved ${addedCount} new order(s) to "${metadata.title}" (${selectedTab}).${skippedCount > 0 ? ` ${skippedCount} already present.` : ''}`,
        });
      } else {
        setNotice({
          type: 'ok',
          text: `All ${orders.length} order(s) are already saved in "${metadata.title}" (${selectedTab}).`,
        });
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save orders to Google Sheet.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmOverwriteAll = async () => {
    setConfirmOverwriteOpen(false);
    const token = workspaceToken ?? getWorkspaceAccessToken();
    if (!token || !metadata || !selectedTab) return;
    setNotice(null);
    setBusyAction('overwrite');
    try {
      const count = await overwriteOrdersInSheet(
        metadata.spreadsheetId,
        selectedTab,
        orders,
        token,
      );
      const p = await readSheetPreview(metadata.spreadsheetId, selectedTab, token).catch(
        () => null,
      );
      if (p) setPreview(p);
      setNotice({
        type: 'ok',
        text: `Updated all ${count} order(s) in "${metadata.title}" (${selectedTab}).`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to overwrite sheet data.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshPreview = async () => {
    const token = workspaceToken ?? getWorkspaceAccessToken();
    if (!token || !metadata || !selectedTab) return;
    setBusyAction('preview');
    try {
      const p = await readSheetPreview(metadata.spreadsheetId, selectedTab, token);
      setPreview(p);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not refresh sheet preview.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Google Sheets Order Sync
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Save customer orders directly to a Google Sheet with item breakdown, delivery zone, promo code, and order status.
            </p>
          </div>
        </div>

        {metadata && (
          <a
            href={metadata.spreadsheetUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors"
          >
            <span>Open Sheet</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {!workspaceToken ? (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs sm:text-sm font-semibold text-slate-900">
              Connect your Google account to save orders to Google Sheets
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Sign in with Google to create a new orders spreadsheet or pick an existing sheet from Drive.
            </p>
          </div>
          <div className="shrink-0">
            <GoogleSignInButton
              onClick={handleGoogleSignIn}
              disabled={authBusy}
              label={authBusy ? 'Connecting...' : 'Sign in with Google'}
              className="px-4 py-2 text-xs"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCreateNewSheet}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0D2B4E] hover:bg-[#091F3A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>
                {busyAction === 'create' ? 'Creating Sheet...' : 'Create New Orders Sheet'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePickExistingSheet}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 hover:border-[#D90479] disabled:opacity-60 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#D90479]" />
              <span>
                {busyAction === 'pick' ? 'Opening Drive Picker...' : 'Pick Existing Sheet'}
              </span>
            </button>

            {recentSheets.length > 0 && (
              <select
                value={metadata?.spreadsheetId ?? ''}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) return;
                  setBusyAction('connect');
                  loadMetadataAndPreview(id, workspaceToken)
                    .then(({meta, chosenTab}) => {
                      setNotice({
                        type: 'ok',
                        text: `Connected "${meta.title}" (tab: ${chosenTab}).`,
                      });
                    })
                    .catch((err) => {
                      setNotice({
                        type: 'err',
                        text:
                          err instanceof Error ? err.message : 'Failed to load spreadsheet.',
                      });
                    })
                    .finally(() => setBusyAction(null));
                }}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 max-w-[240px]"
              >
                <option value="">Recent Google Sheets...</option>
                {recentSheets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <form onSubmit={handleConnectByInput} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={spreadsheetIdInput}
              onChange={(e) => setSpreadsheetIdInput(e.target.value)}
              placeholder="Or paste Google Sheet URL / Spreadsheet ID..."
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#D90479]"
            />
            <button
              type="submit"
              disabled={busyAction !== null || !spreadsheetIdInput.trim()}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
            >
              {busyAction === 'connect' ? 'Loading...' : 'Connect Sheet'}
            </button>
          </form>

          {metadata && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Connected Spreadsheet
                  </p>
                  <p className="text-sm font-bold text-slate-900 truncate">{metadata.title}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <span>Sheet Tab:</span>
                    <select
                      value={selectedTab}
                      onChange={(e) => void handleTabChange(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {metadata.sheets.map((tab) => (
                        <option key={tab.sheetId} value={tab.title}>
                          {tab.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSync}
                      onChange={(e) => setAutoSync(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    <span>Auto-save new orders</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSaveNewOrders}
                  disabled={busyAction !== null || orders.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>
                    {busyAction === 'append'
                      ? 'Saving Orders...'
                      : `Save New Orders (${orders.length})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmOverwriteOpen(true)}
                  disabled={busyAction !== null || orders.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-amber-300 hover:bg-amber-50 disabled:opacity-50 text-amber-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {busyAction === 'overwrite'
                      ? 'Updating All...'
                      : 'Overwrite & Sync All Statuses'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleRefreshPreview}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Table className="w-3.5 h-3.5" />
                  <span>{busyAction === 'preview' ? 'Loading...' : 'Refresh Preview'}</span>
                </button>
              </div>

              {preview && preview.headers.length > 0 && (
                <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
                  <div className="px-3 py-2 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span>
                      Sheet Preview: {selectedTab} ({preview.rows.length} row
                      {preview.rows.length === 1 ? '' : 's'} loaded)
                    </span>
                  </div>
                  <div className="overflow-x-auto max-h-56">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          {preview.headers.slice(0, 8).map((col, idx) => (
                            <th key={idx} className="py-1.5 px-2.5 font-semibold whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                          <th className="py-1.5 px-2.5 font-semibold whitespace-nowrap">Total</th>
                          <th className="py-1.5 px-2.5 font-semibold whitespace-nowrap">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {preview.rows.length === 0 ? (
                          <tr>
                            <td colSpan={10} className="py-4 px-3 text-center text-slate-400">
                              No order rows saved in this sheet tab yet. Click &ldquo;Save New
                              Orders&rdquo; above.
                            </td>
                          </tr>
                        ) : (
                          preview.rows.slice(0, 10).map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-slate-50">
                              {preview.headers.slice(0, 8).map((_, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="py-1.5 px-2.5 text-slate-700 max-w-[160px] truncate"
                                >
                                  {row[cIdx] ?? ''}
                                </td>
                              ))}
                              <td className="py-1.5 px-2.5 font-semibold text-slate-900 whitespace-nowrap">
                                {row[13] ? `৳${row[13]}` : ''}
                              </td>
                              <td className="py-1.5 px-2.5 font-medium text-slate-700 whitespace-nowrap">
                                {row[14] ?? ''}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Explicit Confirmation Dialog before overwriting spreadsheet rows */}
      {confirmOverwriteOpen && metadata && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="overwrite-sheet-title"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h4 id="overwrite-sheet-title" className="text-base font-bold text-slate-900">
                  Overwrite Google Sheet Data?
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOverwriteOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              This will clear columns <strong>A–O</strong> in tab{' '}
              <strong>&ldquo;{selectedTab}&rdquo;</strong> of spreadsheet{' '}
              <strong>&ldquo;{metadata.title}&rdquo;</strong> and rewrite it with all{' '}
              <strong>{orders.length}</strong> current store order(s) and their latest statuses.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOverwriteOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmOverwriteAll}
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
              >
                Confirm Overwrite &amp; Sync
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
