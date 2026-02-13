import { useState } from 'react'

export default function ConfirmDialog({ isOpen, onClose, onConfirm, store }) {
    const [purge, setPurge] = useState(false)
    const [loading, setLoading] = useState(false)

    if (!isOpen || !store) return null

    const handleConfirm = async () => {
        setLoading(true)
        try {
            await onConfirm(store.id, purge)
            onClose()
        } catch (err) {
            console.error('Delete failed:', err)
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
            <div className="relative w-full max-w-md glass-card p-0 animate-slide-up">
                <div className="p-6 text-center">
                    <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-red-500/15 flex items-center justify-center">
                        <svg className="w-7 h-7 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                        </svg>
                    </div>
                    <h3 className="text-lg font-bold text-white mb-2">Delete Store</h3>
                    <p className="text-sm text-surface-400 mb-4">
                        Are you sure you want to delete <span className="font-semibold text-white">{store.name}</span>?
                        This will remove the Helm release and all Kubernetes resources.
                    </p>

                    <label className="inline-flex items-center gap-2 text-sm text-surface-400 cursor-pointer select-none mb-1" htmlFor="purge-toggle">
                        <input
                            id="purge-toggle"
                            type="checkbox"
                            checked={purge}
                            onChange={e => setPurge(e.target.checked)}
                            className="w-4 h-4 rounded border-surface-600 text-red-500 focus:ring-red-500/50 bg-surface-800"
                            aria-label="Purge persistent data"
                        />
                        <span>Purge persistent data (PVCs)</span>
                    </label>
                    <p className="text-xs text-surface-500 mb-4">
                        If unchecked, PVCs may be retained for data recovery.
                    </p>
                </div>

                <div className="flex items-center gap-3 px-6 py-4 border-t border-surface-700/50">
                    <button onClick={onClose} className="btn-ghost flex-1" disabled={loading}>Cancel</button>
                    <button onClick={handleConfirm} className="btn-danger flex-1" disabled={loading}>
                        {loading ? 'Deleting...' : 'Delete Store'}
                    </button>
                </div>
            </div>
        </div>
    )
}
