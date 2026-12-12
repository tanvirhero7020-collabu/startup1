import type {OrderRecord} from '../types/store';

export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: SheetTabInfo[];
}

export interface RecentSpreadsheetSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetPreviewData {
  headers: string[];
  rows: string[][];
}

export const ORDER_SHEET_HEADERS = [
  'Order ID',
  'Date',
  'Customer Name',
  'Phone',
  'Address',
  'City',
  'Delivery Area',
  'Payment Method',
  'Items',
  'Subtotal (BDT)',
  'Discount (BDT)',
  'Promo Code',
  'Delivery Fee (BDT)',
  'Total (BDT)',
  'Status',
];

function escapeA1SheetName(sheetTitle: string): string {
  return `'${sheetTitle.replace(/'/g, "''")}'`;
}

function orderToSheetRow(order: OrderRecord): (string | number)[] {
  const itemsSummary = (order.items ?? [])
    .map((item) =>
      item.optionLabel
        ? `${item.quantity}x ${item.name} (${item.optionLabel})`
        : `${item.quantity}x ${item.name}`,
    )
    .join(', ');

  return [
    order.id,
    order.createdAt,
    order.customerName,
    order.phone,
    order.address,
    order.city,
    order.deliveryArea === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka',
    order.paymentMethod === 'prepay' ? 'Pre-paid (15% Off)' : 'Cash on Delivery',
    itemsSummary,
    order.subtotal,
    order.discount + (order.promoDiscount ?? 0),
    order.promoCode ?? '',
    order.deliveryFee,
    order.total,
    order.status,
  ];
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return trimmed.replace(/[^a-zA-Z0-9-_]/g, '');
}

async function parseGoogleApiError(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as {error?: {message?: string; status?: string}};
    const msg = json?.error?.message;
    if (res.status === 401 || res.status === 403) {
      return msg
        ? `Google permission error (${msg}). Please sign in with Google again to grant Sheets access.`
        : 'Google Sheets permission denied. Please sign in with Google again.';
    }
    return msg || fallback;
  } catch {
    return `${fallback} (HTTP ${res.status})`;
  }
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string,
): Promise<SpreadsheetMetadata> {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  if (!cleanId) {
    throw new Error('Please provide a valid Google Spreadsheet ID or link.');
  }

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(cleanId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (!res.ok) {
    throw new Error(await parseGoogleApiError(res, 'Failed to load spreadsheet details'));
  }

  const data = (await res.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: {title?: string};
    sheets?: {properties?: {sheetId?: number; title?: string}}[];
  };

  const sheets: SheetTabInfo[] = (data.sheets ?? [])
    .map((s) => ({
      sheetId: Number(s.properties?.sheetId ?? 0),
      title: String(s.properties?.title ?? '').trim(),
    }))
    .filter((s) => s.title.length > 0);

  if (sheets.length === 0) {
    throw new Error('This Google Spreadsheet has no readable sheet tabs.');
  }

  return {
    spreadsheetId: data.spreadsheetId || cleanId,
    title: data.properties?.title || 'Google Spreadsheet',
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cleanId)}/edit`,
    sheets,
  };
}

export async function listRecentSpreadsheets(
  accessToken: string,
): Promise<RecentSpreadsheetSummary[]> {
  const query = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime,webViewLink)&orderBy=modifiedTime%20desc&pageSize=10`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (!res.ok) {
    throw new Error(await parseGoogleApiError(res, 'Could not list recent spreadsheets'));
  }
  const data = (await res.json()) as {
    files?: RecentSpreadsheetSummary[];
  };
  return Array.isArray(data.files) ? data.files : [];
}

export async function createOrdersSpreadsheet(
  shopName: string,
  accessToken: string,
): Promise<SpreadsheetMetadata> {
  const safeShop = (shopName || 'Store').trim();
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: `${safeShop} — Orders`,
      },
      sheets: [
        {
          properties: {
            title: 'Orders',
            gridProperties: {
              frozenRowCount: 1,
            },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    throw new Error(await parseGoogleApiError(createRes, 'Failed to create Google Sheet'));
  }

  const created = (await createRes.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: {title?: string};
    sheets?: {properties?: {sheetId?: number; title?: string}}[];
  };

  const spreadsheetId = created.spreadsheetId ?? '';
  const firstSheetTitle = created.sheets?.[0]?.properties?.title || 'Orders';
  const range = `${escapeA1SheetName(firstSheetTitle)}!A1:O1`;

  const headerRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [ORDER_SHEET_HEADERS],
      }),
    },
  );

  if (!headerRes.ok) {
    throw new Error(
      await parseGoogleApiError(headerRes, 'Created sheet, but failed to add column headers'),
    );
  }

  return {
    spreadsheetId,
    title: created.properties?.title || `${safeShop} — Orders`,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`,
    sheets: (created.sheets ?? []).map((s) => ({
      sheetId: Number(s.properties?.sheetId ?? 0),
      title: String(s.properties?.title || firstSheetTitle),
    })),
  };
}

export async function readSheetPreview(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string,
): Promise<SheetPreviewData> {
  const range = `${escapeA1SheetName(sheetTitle)}!A1:O25`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (!res.ok) {
    throw new Error(await parseGoogleApiError(res, 'Failed to read spreadsheet rows'));
  }
  const data = (await res.json()) as {values?: unknown[][]};
  const allRows = Array.isArray(data.values)
    ? data.values.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : []))
    : [];

  if (allRows.length === 0) {
    return {headers: [], rows: []};
  }
  return {
    headers: allRows[0],
    rows: allRows.slice(1),
  };
}

export async function appendOrdersToSheet(
  spreadsheetId: string,
  sheetTitle: string,
  orders: OrderRecord[],
  accessToken: string,
): Promise<{addedCount: number; skippedCount: number}> {
  if (orders.length === 0) {
    return {addedCount: 0, skippedCount: 0};
  }

  const colRange = `${escapeA1SheetName(sheetTitle)}!A:A`;
  const existingRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(colRange)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!existingRes.ok) {
    throw new Error(await parseGoogleApiError(existingRes, 'Failed to check existing sheet rows'));
  }

  const existingJson = (await existingRes.json()) as {values?: unknown[][]};
  const colValues = Array.isArray(existingJson.values) ? existingJson.values : [];
  const hasHeader = colValues.length > 0 && String(colValues[0]?.[0] ?? '').trim().length > 0;
  const existingIds = new Set(
    colValues
      .map((row) => String(row?.[0] ?? '').trim())
      .filter((id) => id.length > 0 && id !== 'Order ID'),
  );

  const pendingOrders = orders.filter((order) => !existingIds.has(order.id));
  const skippedCount = orders.length - pendingOrders.length;

  if (pendingOrders.length === 0 && hasHeader) {
    return {addedCount: 0, skippedCount};
  }

  const rowsToWrite: (string | number)[][] = [];
  if (!hasHeader) {
    rowsToWrite.push(ORDER_SHEET_HEADERS);
  }
  // Write oldest-to-newest so chronological rows stay neat at the bottom
  for (const order of [...pendingOrders].reverse()) {
    rowsToWrite.push(orderToSheetRow(order));
  }

  if (rowsToWrite.length === 0) {
    return {addedCount: 0, skippedCount};
  }

  const appendRange = `${escapeA1SheetName(sheetTitle)}!A1`;
  const appendRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: rowsToWrite,
      }),
    },
  );

  if (!appendRes.ok) {
    throw new Error(await parseGoogleApiError(appendRes, 'Failed to save orders to Google Sheet'));
  }

  return {
    addedCount: pendingOrders.length,
    skippedCount,
  };
}

export async function overwriteOrdersInSheet(
  spreadsheetId: string,
  sheetTitle: string,
  orders: OrderRecord[],
  accessToken: string,
): Promise<number> {
  const clearRange = `${escapeA1SheetName(sheetTitle)}!A:O`;
  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(clearRange)}:clear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    },
  );

  if (!clearRes.ok) {
    throw new Error(await parseGoogleApiError(clearRes, 'Failed to clear existing sheet range'));
  }

  const rows: (string | number)[][] = [
    ORDER_SHEET_HEADERS,
    ...orders.map((order) => orderToSheetRow(order)),
  ];

  const writeRange = `${escapeA1SheetName(sheetTitle)}!A1`;
  const putRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: rows,
      }),
    },
  );

  if (!putRes.ok) {
    throw new Error(
      await parseGoogleApiError(putRes, 'Failed to update orders in Google Sheet'),
    );
  }

  return orders.length;
}
