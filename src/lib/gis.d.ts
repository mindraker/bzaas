/** The slice of Google Identity Services this app actually calls. */
interface GisIdApi {
  initialize(config: {
    client_id: string;
    callback: (response: { credential?: string; select_by?: string }) => void;
    nonce?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: "signin" | "signup" | "use";
    use_fedcm_for_prompt?: boolean;
    itp_support?: boolean;
  }): void;
  prompt(listener?: (n: unknown) => void): void;
  cancel(): void;
  disableAutoSelect(): void;
}

interface Window {
  google?: { accounts?: { id?: GisIdApi } };
}
