'use client'

import { useState } from 'react'
import { Button, Input, Modal, Switch, TextArea } from '@heroui/react'
import { AddCircle, ClipboardText, TrashBinTrash } from '@solar-icons/react'
import type { RoomData } from '@/lib/stats'

interface NewRoomModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (name: string, seed: string) => Promise<void>
}

export function NewRoomModal({ isOpen, onClose, onSubmit }: NewRoomModalProps) {
  const [name, setName] = useState('')
  const [seed, setSeed] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Masukkan nama room terlebih dahulu.')
      return
    }
    setSaving(true)
    try {
      await onSubmit(name.trim(), seed.trim())
      setName('')
      setSeed('')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat room.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Modal.Backdrop>
        <Modal.Container size="md" placement="center">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Icon className="bg-accent/15 text-accent">
                <AddCircle size={20} color="currentColor" weight="Bold" />
              </Modal.Icon>
              <Modal.Heading>Buat Room Baru</Modal.Heading>
            </Modal.Header>
            <form onSubmit={handleSave}>
              <Modal.Body className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="new-room-name" className="text-xs font-medium text-foreground/65">
                    Nama Room / File CSV
                  </label>
                  <Input
                    id="new-room-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="room3_history"
                    required
                    fullWidth
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="new-room-seed" className="text-xs font-medium text-foreground/65">
                    Paste 15 Riwayat Awal dari Bar Game (opsional)
                  </label>
                  <TextArea
                    id="new-room-seed"
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    placeholder="6, 12, 2, 12, 6, 9, 4, 2, 11, 1, 8, 9, 8, 1, 3"
                    rows={3}
                    fullWidth
                    className="font-geist-mono text-xs"
                  />
                </div>
                {error && (
                  <p className="text-xs text-danger bg-danger/10 px-3 py-2 rounded-xl">{error}</p>
                )}
              </Modal.Body>
              <Modal.Footer>
                <Button variant="secondary" onPress={onClose} isDisabled={saving}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" isDisabled={saving}>
                  {saving ? 'Menyimpan...' : 'Simpan Room'}
                </Button>
              </Modal.Footer>
            </form>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}

interface BulkPasteModalProps {
  isOpen: boolean
  room: RoomData | null
  onClose: () => void
  onSubmit: (text: string, replace: boolean) => Promise<void>
}

export function BulkPasteModal({ isOpen, room, onClose, onSubmit }: BulkPasteModalProps) {
  const [text, setText] = useState('')
  const [replace, setReplace] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!text.trim()) {
      setError('Tempel daftar angka terlebih dahulu.')
      return
    }
    setSaving(true)
    try {
      await onSubmit(text.trim(), replace)
      setText('')
      setReplace(false)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Modal.Backdrop>
        <Modal.Container size="md" placement="center">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Icon className="bg-accent/15 text-accent">
                <ClipboardText size={20} color="currentColor" weight="Bold" />
              </Modal.Icon>
              <Modal.Heading>Paste Banyak Spin ({room?.label ?? 'Room'})</Modal.Heading>
            </Modal.Header>
            <form onSubmit={handleSave}>
              <Modal.Body className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="bulk-spin-input" className="text-xs font-medium text-foreground/65">
                    Daftar angka 1 sampai 12 atau piala (pisah spasi atau koma)
                  </label>
                  <TextArea
                    id="bulk-spin-input"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="10, 8, 11, 1, 5, 9, 10, 4, 12, 8, 12, piala, 9(piala), 12, 10"
                    rows={4}
                    required
                    fullWidth
                    className="font-geist-mono text-xs"
                  />
                </div>
                <Switch isSelected={replace} onChange={setReplace}>
                  <Switch.Control>
                    <Switch.Thumb />
                  </Switch.Control>
                  <Switch.Content>
                    <span className="text-xs text-foreground/75">
                      Timpa seluruh riwayat di {room?.file ?? 'CSV'}
                    </span>
                  </Switch.Content>
                </Switch>
                {error && (
                  <p className="text-xs text-danger bg-danger/10 px-3 py-2 rounded-xl">{error}</p>
                )}
              </Modal.Body>
              <Modal.Footer>
                <Button variant="secondary" onPress={onClose} isDisabled={saving}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" isDisabled={saving}>
                  {saving ? 'Menyimpan...' : 'Simpan ke CSV'}
                </Button>
              </Modal.Footer>
            </form>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}

interface ResetRoomModalProps {
  isOpen: boolean
  room: RoomData | null
  onClose: () => void
  onConfirm: () => Promise<void>
}

export function ResetRoomModal({ isOpen, room, onClose, onConfirm }: ResetRoomModalProps) {
  const [busy, setBusy] = useState(false)

  const handleConfirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Modal.Backdrop>
        <Modal.Container size="sm" placement="center">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Icon className="bg-danger/10 text-danger">
                <TrashBinTrash size={20} color="currentColor" weight="Bold" />
              </Modal.Icon>
              <Modal.Heading>Kosongkan Riwayat Room</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-foreground/70 leading-relaxed">
                Seluruh {room?.spins.length ?? 0} spin di file{' '}
                <span className="font-geist-mono text-foreground">{room?.file}</span> akan dihapus.
                Tindakan ini tidak dapat dibatalkan.
              </p>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onPress={onClose} isDisabled={busy}>
                Batal
              </Button>
              <Button variant="danger-soft" onPress={handleConfirm} isDisabled={busy}>
                {busy ? 'Mengosongkan...' : 'Kosongkan CSV'}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}
