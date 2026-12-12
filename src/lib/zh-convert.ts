type ConverterFn = (text: string) => string

let cachedT2Cn: ConverterFn | null = null

export async function toSimplifiedChinese(text: string): Promise<string> {
  if (!text) return text
  if (!cachedT2Cn) {
    const OpenCC = await import('opencc-js/t2cn')
    cachedT2Cn = OpenCC.Converter({ from: 't', to: 'cn' })
  }
  return cachedT2Cn(text)
}
