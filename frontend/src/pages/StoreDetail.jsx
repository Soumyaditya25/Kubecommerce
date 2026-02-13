import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../api'
import StatusBadge from '../components/StatusBadge'
import LogsPanel from '../components/LogsPanel'
import ConfirmDialog from '../components/ConfirmDialog'

export default function StoreDetail() {
    const { id } = useParams()
    const navigate = useNavigate()
    const [store, setStore] = useState(null)
    const [events, setEvents] = useState([])
    const [loading, setLoading] = useState(true)
    const [showDelete, setShowDelete] = useState(false)
    const [error, setError] = useState(null)

    const fetchStore = useCallback(async () => {
        try {
            const data = await api.getStore(id)
            setStore(data.store)
            setEvents(data.events || [])
            setError(null)
        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }, [id])

    useEffect(() => {
        fetchStore()
        const interval = setInterval(fetchStore, 5000)
        return () => clearInterval(interval)
    }, [fetchStore])

    const handleDelete = async (storeId, purge) => {
        await api.deleteStore(storeId, purge)
        navigate('/')
    }

    if (loading) {
        return (
            <div className="max-w-5xl mx-auto">
                <div className="glass-card p-12 text-center">
                    <div className="w-8 h-8 mx-auto border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
                    <p className="text-surface-400 text-sm mt-4">Loading store details...</p>
                </div>
            </div>
        )
    }

    if (error || !store) {
        return (
            <div className="max-w-5xl mx-auto">
                <div className="glass-card p-12 text-center">
                    <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-red-500/15 flex items-center justify-center">
                        <svg className="w-7 h-7 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                        </svg>
                    </div>
                    <p className="text-surface-300 font-medium">Store not found</p>
                    <p className="text-surface-500 text-sm mt-1">{error || 'The requested store could not be loaded.'}</p>
                    <button onClick={() => navigate('/')} className="btn-ghost mt-4">← Back to Dashboard</button>
                </div>
            </div>
        )
    }

    return (
        <div className="max-w-5xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between">
                <div className="flex items-center gap-4">
                    <button onClick={() => navigate('/')} className="w-10 h-10 rounded-xl bg-surface-800 hover:bg-surface-700 flex items-center justify-center text-surface-400 hover:text-white transition-colors">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                        </svg>
                    </button>
                    <div>
                        <div className="flex items-center gap-3">
                            <h1 className="text-2xl font-bold text-white">{store.name}</h1>
                            <StatusBadge status={store.status} />
                        </div>
                        <p className="text-surface-500 text-sm mt-1 font-mono">{store.id}</p>
                    </div>
                </div>

                {store.status !== 'DELETING' && (
                    <button onClick={() => setShowDelete(true)} className="btn-danger">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        Delete Store
                    </button>
                )}
            </div>

            {/* Info Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Store Info */}
                <div className="glass-card p-6 space-y-4">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-surface-400">Store Information</h3>

                    <div className="space-y-3">
                        <InfoRow label="Namespace" value={store.namespace} mono />
                        <InfoRow label="Helm Release" value={store.helm_release} mono />
                        <InfoRow label="Hostname" value={store.hostname} />
                        <InfoRow label="PVC Size" value={store.pvc_size || '1Gi'} />
                        <InfoRow label="Created" value={new Date(store.created_at).toLocaleString()} />
                        <InfoRow label="Updated" value={new Date(store.updated_at).toLocaleString()} />
                    </div>
                </div>

                {/* Links & Error */}
                <div className="space-y-5">
                    {store.status === 'READY' && (
                        <div className="glass-card p-6 space-y-4">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-surface-400">Quick Links</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <a
                                    href={store.store_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/15 transition-colors group"
                                >
                                    <div className="w-10 h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center">
                                        <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
                                        </svg>
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-emerald-400 group-hover:text-emerald-300">Storefront</p>
                                        <p className="text-xs text-surface-500">Visit shop</p>
                                    </div>
                                </a>
                                <a
                                    href={store.admin_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-3 p-4 rounded-xl bg-primary-500/10 border border-primary-500/20 hover:bg-primary-500/15 transition-colors group"
                                >
                                    <div className="w-10 h-10 rounded-lg bg-primary-500/20 flex items-center justify-center">
                                        <svg className="w-5 h-5 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                        </svg>
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-primary-400 group-hover:text-primary-300">WP Admin</p>
                                        <p className="text-xs text-surface-500">Manage store</p>
                                    </div>
                                </a>
                            </div>
                        </div>
                    )}

                    {store.last_error && (
                        <div className="glass-card p-6 border-red-500/30">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-red-400 mb-3">Last Error</h3>
                            <pre className="text-sm text-red-300 bg-red-500/5 p-4 rounded-xl overflow-x-auto whitespace-pre-wrap border border-red-500/20">
                                {store.last_error}
                            </pre>
                        </div>
                    )}
                </div>
            </div>

            {/* Provisioning Events */}
            <div className="glass-card overflow-hidden">
                <div className="px-6 py-4 border-b border-surface-700/50 flex items-center justify-between">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-surface-400">
                        Provisioning Events
                    </h3>
                    <span className="text-xs text-surface-500">{events.length} events</span>
                </div>
                <LogsPanel events={events} />
            </div>

            {/* Delete Confirm */}
            <ConfirmDialog
                isOpen={showDelete}
                store={store}
                onClose={() => setShowDelete(false)}
                onConfirm={handleDelete}
            />
        </div>
    )
}

function InfoRow({ label, value, mono }) {
    return (
        <div className="flex items-center justify-between py-1">
            <span className="text-sm text-surface-500">{label}</span>
            <span className={`text-sm text-surface-200 ${mono ? 'font-mono' : ''}`}>{value}</span>
        </div>
    )
}
