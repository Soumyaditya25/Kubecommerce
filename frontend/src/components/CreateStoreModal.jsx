import { useState } from 'react'
import { api } from '../api'

export default function CreateStoreModal({ isOpen, onClose, onCreated }) {
    const [name, setName] = useState('')
    const [hostname, setHostname] = useState('')
    const [pvcSize, setPvcSize] = useState('1Gi')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    if (!isOpen) return null

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')

        if (!name.trim()) {
            setError('Store name is required')
            return
        }

        setLoading(true)
        try {
            const store = await api.createStore({
                name: name.trim(),
                hostname: hostname.trim() || undefined,
                pvcSize,
            })
            setName('')
            setHostname('')
            setPvcSize('1Gi')
            onCreated(store)
            onClose()
        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

            {/* Modal */}
            <div className="relative w-full max-w-lg glass-card p-0 animate-slide-up">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-5 border-b border-surface-700/50">
                    <div>
                        <h2 className="text-lg font-bold text-white">Create New Store</h2>
                        <p className="text-sm text-surface-400 mt-0.5">Deploy a WooCommerce store on Kubernetes</p>
                    </div>
                    <button onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-surface-700 flex items-center justify-center text-surface-400 hover:text-white transition-colors">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 space-y-5">
                    {error && (
                        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm animate-slide-down">
                            <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            {error}
                        </div>
                    )}

                    <div>
                        <label htmlFor="store-name" className="block text-sm font-medium text-surface-300 mb-2">
                            Store Name <span className="text-red-400">*</span>
                        </label>
                        <input
                            id="store-name"
                            type="text"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            placeholder="my-awesome-store"
                            className="input-field"
                            autoFocus
                            required
                            maxLength={63}
                            aria-label="Store name"
                        />
                        <p className="mt-1.5 text-xs text-surface-500">
                            Lowercase letters, numbers, and dashes. Max 63 characters.
                        </p>
                    </div>

                    <div>
                        <label htmlFor="store-hostname" className="block text-sm font-medium text-surface-300 mb-2">
                            Hostname <span className="text-surface-500">(optional)</span>
                        </label>
                        <input
                            id="store-hostname"
                            type="text"
                            value={hostname}
                            onChange={e => setHostname(e.target.value)}
                            placeholder="auto-generated from store name"
                            className="input-field"
                            aria-label="Store hostname"
                        />
                        <p className="mt-1.5 text-xs text-surface-500">
                            Leave blank for auto-generated hostname
                        </p>
                    </div>

                    <div>
                        <label htmlFor="pvc-size" className="block text-sm font-medium text-surface-300 mb-2">
                            Database Storage Size
                        </label>
                        <select
                            id="pvc-size"
                            value={pvcSize}
                            onChange={e => setPvcSize(e.target.value)}
                            className="input-field appearance-none"
                            aria-label="PVC storage size"
                        >
                            <option value="512Mi">512 Mi</option>
                            <option value="1Gi">1 Gi</option>
                            <option value="2Gi">2 Gi</option>
                            <option value="5Gi">5 Gi</option>
                            <option value="10Gi">10 Gi</option>
                        </select>
                    </div>

                    {/* Info box */}
                    <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-primary-500/5 border border-primary-500/20">
                        <svg className="w-5 h-5 text-primary-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p className="text-xs text-surface-400 leading-relaxed">
                            This will create an isolated Kubernetes namespace with WordPress + WooCommerce, MariaDB with persistent storage, and an Ingress resource. A sample product and Cash on Delivery payment method will be configured automatically.
                        </p>
                    </div>
                </form>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-surface-700/50">
                    <button type="button" onClick={onClose} className="btn-ghost" disabled={loading}>
                        Cancel
                    </button>
                    <button onClick={handleSubmit} className="btn-primary" disabled={loading || !name.trim()}>
                        {loading ? (
                            <>
                                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                </svg>
                                Creating...
                            </>
                        ) : (
                            <>
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                                </svg>
                                Create Store
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    )
}
