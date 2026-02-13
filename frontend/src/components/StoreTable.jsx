import { useNavigate } from 'react-router-dom'
import StatusBadge from './StatusBadge'

export default function StoreTable({ stores, onDelete }) {
    const navigate = useNavigate()

    if (!stores || stores.length === 0) {
        return (
            <div className="glass-card p-12 text-center animate-fade-in">
                <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-surface-800 flex items-center justify-center">
                    <svg className="w-8 h-8 text-surface-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                </div>
                <p className="text-surface-400 font-medium">No stores yet</p>
                <p className="text-surface-500 text-sm mt-1">Create your first WooCommerce store to get started</p>
            </div>
        )
    }

    return (
        <div className="glass-card overflow-hidden animate-fade-in">
            <div className="overflow-x-auto">
                <table className="w-full">
                    <thead>
                        <tr className="border-b border-surface-700/50">
                            <th className="text-left px-6 py-4 text-xs font-semibold uppercase tracking-wider text-surface-400">Store</th>
                            <th className="text-left px-6 py-4 text-xs font-semibold uppercase tracking-wider text-surface-400">Status</th>
                            <th className="text-left px-6 py-4 text-xs font-semibold uppercase tracking-wider text-surface-400">Hostname</th>
                            <th className="text-left px-6 py-4 text-xs font-semibold uppercase tracking-wider text-surface-400">Namespace</th>
                            <th className="text-left px-6 py-4 text-xs font-semibold uppercase tracking-wider text-surface-400">Created</th>
                            <th className="text-right px-6 py-4 text-xs font-semibold uppercase tracking-wider text-surface-400">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-700/30">
                        {stores.map(store => (
                            <tr
                                key={store.id}
                                className="hover:bg-surface-800/40 transition-colors cursor-pointer group"
                                onClick={() => navigate(`/stores/${store.id}`)}
                            >
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary-500/20 to-purple-600/20 border border-primary-500/30 flex items-center justify-center">
                                            <svg className="w-4 h-4 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" />
                                            </svg>
                                        </div>
                                        <div>
                                            <p className="font-semibold text-white text-sm">{store.name}</p>
                                            <p className="text-xs text-surface-500 font-mono">{store.id.substring(0, 8)}</p>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <StatusBadge status={store.status} />
                                </td>
                                <td className="px-6 py-4">
                                    {store.status === 'READY' ? (
                                        <a
                                            href={store.store_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-sm text-primary-400 hover:text-primary-300 hover:underline"
                                            onClick={e => e.stopPropagation()}
                                        >
                                            {store.hostname}
                                        </a>
                                    ) : (
                                        <span className="text-sm text-surface-500">{store.hostname}</span>
                                    )}
                                </td>
                                <td className="px-6 py-4">
                                    <span className="text-sm text-surface-400 font-mono">{store.namespace}</span>
                                </td>
                                <td className="px-6 py-4">
                                    <span className="text-sm text-surface-400">
                                        {new Date(store.created_at).toLocaleDateString('en-US', {
                                            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                                        })}
                                    </span>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        {store.status === 'READY' && (
                                            <>
                                                <a
                                                    href={store.store_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="btn-ghost text-xs py-1.5 px-3"
                                                    onClick={e => e.stopPropagation()}
                                                    title="Open Storefront"
                                                >
                                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                                    </svg>
                                                    Store
                                                </a>
                                                <a
                                                    href={store.admin_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="btn-ghost text-xs py-1.5 px-3"
                                                    onClick={e => e.stopPropagation()}
                                                    title="Open Admin"
                                                >
                                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                    </svg>
                                                    Admin
                                                </a>
                                            </>
                                        )}
                                        {(store.status !== 'DELETING') && (
                                            <button
                                                onClick={e => { e.stopPropagation(); onDelete(store); }}
                                                className="btn-ghost text-xs py-1.5 px-3 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                                                title="Delete Store"
                                            >
                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                </svg>
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    )
}
