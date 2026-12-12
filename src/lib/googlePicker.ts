export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  url?: string;
  iconUrl?: string;
  sizeBytes?: number;
}

interface PickerCallbackDoc {
  id?: string;
  name?: string;
  mimeType?: string;
  url?: string;
  iconUrl?: string;
  sizeBytes?: number;
}

interface PickerCallbackData {
  action?: string;
  docs?: PickerCallbackDoc[];
}

interface GooglePickerInstance {
  setVisible: (visible: boolean) => void;
}

interface GooglePickerBuilder {
  addView: (viewId: unknown) => GooglePickerBuilder;
  setOAuthToken: (token: string) => GooglePickerBuilder;
  setCallback: (cb: (data: PickerCallbackData) => void) => GooglePickerBuilder;
  setOrigin: (origin: string) => GooglePickerBuilder;
  setTitle: (title: string) => GooglePickerBuilder;
  build: () => GooglePickerInstance;
}

declare global {
  interface Window {
    gapi?: {
      load: (api: string, options: {callback: () => void; onerror?: () => void}) => void;
    };
    google?: {
      picker?: {
        PickerBuilder: new () => GooglePickerBuilder;
        DocsView?: new (viewId?: string) => {
          setIncludeFolders?: (include: boolean) => unknown;
          setMimeTypes?: (mimeTypes: string) => unknown;
        };
        ViewId: {
          DOCS: string;
          DOCS_IMAGES: string;
        };
        Action: {
          PICKED: string;
          CANCEL: string;
        };
      };
    };
  }
}

let pickerLoadPromise: Promise<void> | null = null;

function ensureGapiScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker can only run in the browser.'));
  }
  if (window.gapi) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="apis.google.com/js/api.js"]',
    );
    if (existing) {
      const checkInterval = setInterval(() => {
        if (window.gapi) {
          clearInterval(checkInterval);
          clearTimeout(timeoutId);
          resolve();
        }
      }, 50);
      const timeoutId = setTimeout(() => {
        clearInterval(checkInterval);
        if (window.gapi) resolve();
        else reject(new Error('Timed out loading Google Picker script.'));
      }, 8000);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google API script.'));
    document.head.appendChild(script);
  });
}

export async function loadGooglePickerApi(): Promise<void> {
  if (typeof window !== 'undefined' && window.google?.picker) {
    return;
  }
  if (!pickerLoadPromise) {
    pickerLoadPromise = ensureGapiScript().then(
      () =>
        new Promise<void>((resolve, reject) => {
          if (!window.gapi) {
            reject(new Error('Google API client is unavailable.'));
            return;
          }
          window.gapi.load('picker', {
            callback: () => resolve(),
            onerror: () => reject(new Error('Failed to initialize Google Picker widget.')),
          });
        }),
    ).catch((err) => {
      pickerLoadPromise = null;
      throw err;
    });
  }
  return pickerLoadPromise;
}

export async function openGooglePicker(
  accessToken: string,
  options?: {imagesOnly?: boolean; spreadsheetsOnly?: boolean; title?: string},
): Promise<PickedDriveFile | null> {
  await loadGooglePickerApi();

  const pickerApi = window.google?.picker;
  if (!pickerApi) {
    throw new Error('Google Picker failed to load.');
  }

  const pickerOrigin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  return new Promise<PickedDriveFile | null>((resolve) => {
    let builder = new pickerApi.PickerBuilder();

    if (options?.spreadsheetsOnly && pickerApi.DocsView) {
      const sheetsView = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
      sheetsView.setMimeTypes?.('application/vnd.google-apps.spreadsheet');
      sheetsView.setIncludeFolders?.(true);
      builder = builder.addView(sheetsView);
    } else if (options?.imagesOnly) {
      builder = builder
        .addView(pickerApi.ViewId.DOCS_IMAGES)
        .addView(pickerApi.ViewId.DOCS);
    } else {
      builder = builder
        .addView(pickerApi.ViewId.DOCS)
        .addView(pickerApi.ViewId.DOCS_IMAGES);
    }

    if (options?.title) {
      builder = builder.setTitle(options.title);
    }

    const picker = builder
      .setOAuthToken(accessToken)
      .setOrigin(pickerOrigin)
      .setCallback((data: PickerCallbackData) => {
        if (data.action === pickerApi.Action.PICKED && data.docs && data.docs.length > 0) {
          const doc = data.docs[0];
          resolve({
            id: doc.id ?? '',
            name: doc.name ?? 'Google Drive File',
            mimeType: doc.mimeType ?? 'application/octet-stream',
            url: doc.url,
            iconUrl: doc.iconUrl,
            sizeBytes: doc.sizeBytes,
          });
        } else if (data.action === pickerApi.Action.CANCEL) {
          resolve(null);
        }
      })
      .build();

    picker.setVisible(true);
  });
}

export async function fetchDriveFileAsDataUrl(
  fileId: string,
  accessToken: string,
): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (!res.ok) {
    throw new Error(`Could not download Drive file (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read Drive file contents.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read Drive file blob.'));
    reader.readAsDataURL(blob);
  });
}
