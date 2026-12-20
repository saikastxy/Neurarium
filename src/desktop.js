// Windows exposes these handlers from its isolated preload script. WebKit
// registers the equivalent handlers directly on the Mac.
export const windows=window.neurarium
export const handlers=windows??window.webkit?.messageHandlers
const macKeys=!windows&&(handlers?.saveImage||navigator.platform.startsWith('Mac'))
export const altKeyName=macKeys?'⌥':'Alt'
export const exportShortcut=macKeys?'⌘ S':'Ctrl+S'
