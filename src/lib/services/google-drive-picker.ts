import { GOOGLE_CLIENT_ID, GOOGLE_PICKER_API_KEY } from "@/configuration";

// Google's own file picker, opened with the "drive.file" permission: the app can read only the files the person
// picks in it, nothing else in their Drive. The files are downloaded in the browser and uploaded as receipts, so
// no Google token ever reaches our server.
export const googleDriveConfigured = (): boolean => Boolean(GOOGLE_CLIENT_ID && GOOGLE_PICKER_API_KEY);

type TokenClient = { requestAccessToken(options?: { prompt?: string }): void };
type GoogleWindow = {
  google?: {
    accounts: { oauth2: { initTokenClient(config: { client_id: string; scope: string; callback(response: { access_token?: string; error?: string }): void; error_callback?(error: { type: string }): void }): TokenClient } };
    picker?: PickerApi;
  };
  gapi?: { load(name: string, options: { callback(): void; onerror(): void }): void };
};
type PickerApi = {
  PickerBuilder: new () => PickerBuilder;
  DocsView: new (viewId: string) => { setMimeTypes(types: string): unknown; setIncludeFolders(value: boolean): unknown };
  ViewId: { DOCS: string };
  Feature: { MULTISELECT_ENABLED: string };
  Action: { PICKED: string; CANCEL: string };
};
type PickerBuilder = {
  setOAuthToken(token: string): PickerBuilder;
  setDeveloperKey(key: string): PickerBuilder;
  addView(view: unknown): PickerBuilder;
  enableFeature(feature: string): PickerBuilder;
  setCallback(callback: (data: { action: string; docs?: Array<{ id: string; name: string; mimeType: string }> }) => void): PickerBuilder;
  build(): { setVisible(visible: boolean): void };
};

const w = () => window as unknown as GoogleWindow;
const addScript = (src: string) =>
  new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Google Drive could not load. Check your connection and try again."));
    document.head.appendChild(script);
  });

async function loadGoogle(): Promise<void> {
  await Promise.all([addScript("https://accounts.google.com/gsi/client"), addScript("https://apis.google.com/js/api.js")]);
  await new Promise<void>((resolve, reject) => w().gapi!.load("picker", { callback: resolve, onerror: () => reject(new Error("Google Drive could not load.")) }));
}

function requestToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    w().google!.accounts.oauth2
      .initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: "https://www.googleapis.com/auth/drive.file",
        callback: (response) => (response.access_token ? resolve(response.access_token) : reject(new Error("Google did not allow access."))),
        error_callback: (error) => reject(new Error(error.type === "popup_closed" ? "cancelled" : "Google sign-in did not finish."))
      })
      .requestAccessToken();
  });
}

/** Lets the person pick receipt files in Google Drive. Resolves with the downloaded files (empty if they cancel). */
export async function pickReceiptsFromGoogleDrive(): Promise<File[]> {
  await loadGoogle();
  let token: string;
  try {
    token = await requestToken();
  } catch (error) {
    if (error instanceof Error && error.message === "cancelled") return [];
    throw error;
  }
  const picker = w().google!.picker!;
  const docs = await new Promise<Array<{ id: string; name: string; mimeType: string }>>((resolve) => {
    const view = new picker.DocsView(picker.ViewId.DOCS) as unknown as { setMimeTypes(types: string): unknown };
    view.setMimeTypes("application/pdf,image/jpeg,image/png,image/webp,image/heic,image/gif");
    new picker.PickerBuilder()
      .setOAuthToken(token)
      .setDeveloperKey(GOOGLE_PICKER_API_KEY)
      .addView(view)
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .setCallback((data) => {
        if (data.action === picker.Action.PICKED) resolve(data.docs ?? []);
        else if (data.action === picker.Action.CANCEL) resolve([]);
      })
      .build()
      .setVisible(true);
  });
  const files: File[] = [];
  for (const doc of docs) {
    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`Could not download ${doc.name} from Google Drive.`);
    files.push(new File([await response.blob()], doc.name, { type: doc.mimeType }));
  }
  return files;
}
