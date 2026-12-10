// Plaid Link is Plaid's own pop-up. It must be loaded from Plaid's address, so it is added to the page on demand.
type PlaidHandler = { open(): void; destroy(): void };
type PlaidGlobal = { create(config: { token: string; onSuccess(publicToken: string): void; onExit(error: { error_message?: string } | null): void }): PlaidHandler };

const SCRIPT_URL = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";

function loadScript(): Promise<PlaidGlobal> {
  const existing = (window as unknown as { Plaid?: PlaidGlobal }).Plaid;
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const loaded = (window as unknown as { Plaid?: PlaidGlobal }).Plaid;
      if (loaded) resolve(loaded);
      else reject(new Error("The bank connection window could not load."));
    };
    script.onerror = () => reject(new Error("The bank connection window could not load. Check your connection and try again."));
    document.head.appendChild(script);
  });
}

/** Opens Plaid's pop-up. Resolves with the public token, or null if the person closed it. */
export async function openPlaidLink(linkToken: string): Promise<string | null> {
  const Plaid = await loadScript();
  return new Promise((resolve, reject) => {
    const handler = Plaid.create({
      token: linkToken,
      onSuccess: (publicToken) => {
        resolve(publicToken);
        handler.destroy();
      },
      onExit: (error) => {
        if (error?.error_message) reject(new Error(error.error_message));
        else resolve(null);
        handler.destroy();
      }
    });
    handler.open();
  });
}
