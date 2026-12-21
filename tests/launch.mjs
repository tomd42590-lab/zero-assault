import { chromium, firefox } from 'playwright'
export const useFirefox = process.env.GALLIUM_DRIVER === 'softpipe'
export const mobile = useFirefox ? { hasTouch: true } : { hasTouch: true, isMobile: true }
// ARM proot SwiftShader can crash during JIT. Use the Mesa path only on an X display.
export function launch() {
  if (useFirefox)
    return firefox.launch({
      headless: false,
      firefoxUserPrefs: {
        'webgl.force-enabled': true,
        'webgl.disabled': false,
        'webgl.out-of-process': false,
        'gfx.webrender.software': true,
      },
    })
  const mesa = !!process.env.DISPLAY
  return chromium.launch({
    headless: !mesa,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--ignore-gpu-blocklist',
      ...(mesa
        ? ['--use-gl=angle', '--use-angle=gl', '--disable-gpu-sandbox']
        : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    ],
  })
}
