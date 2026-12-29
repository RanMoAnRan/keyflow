import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

type QrCodeCanvasProps = {
  value: string
  size?: number
  alt?: string
  className?: string
}

export function QrCodeCanvas({ value, size = 200, alt = '支付二维码', className }: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    if (!value) {
      setDataUrl('')
      setFailed(false)
      return
    }

    setFailed(false)
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#09090b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) {
          setDataUrl(url)
        }
      })
      .catch(() => {
        if (active) {
          setFailed(true)
        }
      })

    return () => {
      active = false
    }
  }, [value, size])

  if (failed) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
        style={{ width: size, height: size }}
      >
        二维码生成失败，请使用下方支付链接
      </div>
    )
  }

  if (!dataUrl) {
    return (
      <div
        className="flex items-center justify-center rounded-lg bg-zinc-100 text-xs text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500"
        style={{ width: size, height: size }}
      >
        正在生成二维码...
      </div>
    )
  }

  return <img src={dataUrl} alt={alt} width={size} height={size} className={className} />
}
