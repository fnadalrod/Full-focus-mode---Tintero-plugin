// The SDK typings are ambient (they declare the TinteroSDK namespace), so they
// come in by reference rather than by import.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../tintero-plugin-sdk.d.ts" />

export { };

declare global {
    interface Window {
        /**
         * Injected by the host into the plugin iframe. Typed as the whole SDK
         * surface (not a hand-copied subset, which drifted) and **optional**:
         * running the panel outside Tintero (`npm run dev`) there is no host, and
         * every call site has to cope with that.
         */
        tintero?: TinteroSDK.TinteroAPI;
        registerPlugin?: (plugin: TinteroPlugin) => void;
        TinteroPlugin?: typeof TinteroPlugin;
    }
}
