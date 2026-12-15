'use client'
import { useEffect, useRef, useState } from 'react'

// Abre a câmera do aparelho dentro do sistema, com botão para tirar a foto.
export default function CameraNota({ onCapture, onClose, onFallback }: {
  onCapture: (f: File) => void
  onClose: () => void
  onFallback: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [erro, setErro] = useState('')
  const [pronto, setPronto] = useState(false)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setErro('Este aparelho não permite abrir a câmera por aqui.'); return }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } },
          audio: false,
        })
        if (!vivo) { s.getTracks().forEach(t => t.stop()); return }
        streamRef.current = s
        const v = videoRef.current
        if (v) { v.srcObject = s; await v.play().catch(() => {}); setPronto(true) }
      } catch {
        setErro('Não consegui abrir a câmera. Libere a permissão da câmera no navegador e tente de novo.')
      }
    })()
    return () => { vivo = false; streamRef.current?.getTracks().forEach(t => t.stop()) }
  }, [])

  const tirar = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const cv = document.createElement('canvas')
    cv.width = v.videoWidth; cv.height = v.videoHeight
    cv.getContext('2d')!.drawImage(v, 0, 0)
    cv.toBlob(b => {
      if (!b) return
      streamRef.current?.getTracks().forEach(t => t.stop())
      onCapture(new File([b], 'foto-nota.jpg', { type: 'image/jpeg' }))
    }, 'image/jpeg', 0.9)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 2000, background: '#000', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <video ref={videoRef} playsInline muted autoPlay style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        {!erro && <div style={{ position: 'absolute', top: 14, left: 0, right: 0, textAlign: 'center', color: '#fff', fontSize: 13, textShadow: '0 1px 4px #000' }}>
          Enquadre a nota inteira, com boa luz
        </div>}
        {erro && <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', justifyContent: 'center', padding: 28, textAlign: 'center', color: '#fff', fontSize: 14 }}>
          <p>{erro}</p>
          <button onClick={onFallback} style={{ height: 42, padding: '0 20px', borderRadius: 8, border: 'none', background: '#B8863E', color: '#fff', fontWeight: 700, fontSize: 14 }}>Usar a câmera do aparelho</button>
        </div>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px calc(18px + env(safe-area-inset-bottom))', background: '#111' }}>
        <button onClick={onClose} style={{ height: 44, padding: '0 18px', borderRadius: 8, border: '1px solid #555', background: 'transparent', color: '#fff', fontSize: 14 }}>Cancelar</button>
        <button onClick={tirar} disabled={!pronto} aria-label="Tirar foto" style={{ width: 68, height: 68, borderRadius: '50%', border: '4px solid #fff', background: pronto ? '#B8863E' : '#555' }} />
        <span style={{ width: 82 }} />
      </div>
    </div>
  )
}
