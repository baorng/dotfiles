import { shellExec } from "./zebar";

// The webview cannot read other apps' icons, so macOS draws each one into a
// PNG through its scripting bridge. zpack.json allows exactly this script text,
// so its argsRegex must be regenerated whenever the script changes.
const ICON_SCRIPT = [
  'ObjC.import("AppKit");',
  "function run(argv) {",
  "const workspace = $.NSWorkspace.sharedWorkspace;",
  "const url = workspace.URLForApplicationWithBundleIdentifier(argv[0]);",
  'if (url.isNil()) return "";',
  "const size = 48;",
  "const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(null, size, size, 8, 4, true, false, $.NSCalibratedRGBColorSpace, 0, 0);",
  "$.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep));",
  "workspace.iconForFile(url.path).drawInRect($.NSMakeRect(0, 0, size, size));",
  "$.NSGraphicsContext.currentContext.flushGraphics;",
  "return rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $()).base64EncodedStringWithOptions(0).js;",
  "}",
].join(" ");

const CACHE_PREFIX = "app-icon-48:";
const pending = new Map<string, Promise<string | undefined>>();

/** Resolves to a data URL for the app's icon, or undefined if it has none. */
export function loadAppIcon(bundleId: string): Promise<string | undefined> {
  const cached = localStorage.getItem(CACHE_PREFIX + bundleId);
  if (cached) return Promise.resolve(cached);

  let request = pending.get(bundleId);
  if (!request) {
    request = renderIcon(bundleId).finally(() => pending.delete(bundleId));
    pending.set(bundleId, request);
  }
  return request;
}

async function renderIcon(bundleId: string): Promise<string | undefined> {
  try {
    const result = await shellExec("/usr/bin/osascript", [
      "-l",
      "JavaScript",
      "-e",
      ICON_SCRIPT,
      bundleId,
    ]);
    const png = result.stdout.trim();
    if (result.code !== 0 || !png) return undefined;

    const icon = `data:image/png;base64,${png}`;
    localStorage.setItem(CACHE_PREFIX + bundleId, icon);
    return icon;
  } catch {
    return undefined;
  }
}
