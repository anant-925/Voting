declare module 'qrcode' {
  export default {
    toCanvas(canvas: HTMLCanvasElement, text: string, options: {
      width: number
      margin: number
      color: { dark: string; light: string }
    }, callback: (error?: Error) => void): void
  }
}
