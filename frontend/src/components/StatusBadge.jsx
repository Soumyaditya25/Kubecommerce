export default function StatusBadge({ status }) {
    const statusMap = {
        READY: { class: 'status-ready', dot: 'bg-emerald-400', label: 'Ready' },
        PROVISIONING: { class: 'status-provisioning', dot: 'bg-amber-400 animate-pulse', label: 'Provisioning' },
        FAILED: { class: 'status-failed', dot: 'bg-red-400', label: 'Failed' },
        DELETING: { class: 'status-deleting', dot: 'bg-orange-400 animate-pulse', label: 'Deleting' },
        PENDING: { class: 'status-pending', dot: 'bg-blue-400', label: 'Pending' },
    }

    const info = statusMap[status] || { class: 'status-pending', dot: 'bg-surface-400', label: status }

    return (
        <span className={`status-badge ${info.class}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${info.dot}`} />
            {info.label}
        </span>
    )
}
