import { useState, useEffect, useCallback } from 'react'
import { api } from '../api'
import KpiCard from '../components/KpiCard'
import StoreTable from '../components/StoreTable'
import CreateStoreModal from '../components/CreateStoreModal'
import ConfirmDialog from '../components/ConfirmDialog'

export default function Dashboard() {
    const [stores, setStores] = useState([])
    const [summary, setSummary] = useState({ total: 0, ready: 0, provisioning: 0, failed: 0 })
    const [showCreate, setShowCreate] = useState(false)
    const [deleteTarget, setDeleteTarget] = useState(null)
    const [loading, setLoading] = useState(true)

    const fetchStores = useCallback(async () => {
        try {
            const data = await api.listStores()
            setStores(data.stores || [])
            setSummary(data.summary || { total: 0, ready: 0, provisioning: 0, failed: 0 })
        } catch (err) {
            console.error('Failed to fetch stores:', err)
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchStores()
        const interval = setInterval(fetchStores, 5000)
        return () => clearInterval(interval)
    }, [fetchStores])

    const handleCreated = () => {
        fetchStores()
    }

    const handleDelete = async (storeId, purge) => {
        await api.deleteStore(storeId, purge)
        fetchStores()
    }

    return (
        <div className="max-w-7xl mx-auto space-y-8">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-white">Dashboard</h1>
                    <p className="text-surface-400 text-sm mt-1">Manage your WooCommerce stores on Kubernetes</p>
                </div>
                <button onClick={() => setShowCreate(true)} className="btn-primary">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                    Create Store
                </button>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <KpiCard
                    title="Total Stores"
                    value={summary.total}
                    color="indigo"
                    icon={
                        <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                        </svg>
                    }
                />
                <KpiCard
                    title="Ready"
                    value={summary.ready}
                    color="emerald"
                    subtitle="Stores live & serving"
                    icon={
                        <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    }
                />
                <KpiCard
                    title="Provisioning"
                    value={summary.provisioning}
                    color="amber"
                    subtitle="In progress"
                    icon={
                        <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                    }
                />
                <KpiCard
                    title="Failed"
                    value={summary.failed}
                    color="red"
                    subtitle="Needs attention"
                    icon={
                        <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    }
                />
            </div>

            {/* Stores Table */}
            <div>
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-semibold text-white">All Stores</h2>
                    <button onClick={fetchStores} className="btn-ghost text-sm">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <div className="glass-card p-12 text-center">
                        <div className="w-8 h-8 mx-auto border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
                        <p className="text-surface-400 text-sm mt-4">Loading stores...</p>
                    </div>
                ) : (
                    <StoreTable stores={stores} onDelete={(store) => setDeleteTarget(store)} />
                )}
            </div>

            {/* Modals */}
            <CreateStoreModal
                isOpen={showCreate}
                onClose={() => setShowCreate(false)}
                onCreated={handleCreated}
            />
            <ConfirmDialog
                isOpen={!!deleteTarget}
                store={deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDelete}
            />
        </div>
    )
}
