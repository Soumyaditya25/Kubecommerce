export default function LogsPanel({ events }) {
    if (!events || events.length === 0) {
        return (
            <div className="text-center py-8 text-surface-500 text-sm">
                No provisioning events yet
            </div>
        )
    }

    const levelColors = {
        info: 'text-blue-400',
        warn: 'text-amber-400',
        error: 'text-red-400',
    }

    const levelIcons = {
        info: '●',
        warn: '▲',
        error: '✕',
    }

    return (
        <div className="space-y-0">
            {events.map((event, idx) => (
                <div
                    key={event.id || idx}
                    className="flex items-start gap-3 px-4 py-3 border-b border-surface-700/30 last:border-0 hover:bg-surface-800/40 transition-colors group"
                >
                    <span className={`mt-1 text-xs ${levelColors[event.level] || 'text-surface-400'}`}>
                        {levelIcons[event.level] || '●'}
                    </span>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm text-surface-300">{event.message}</p>
                        {event.raw_output && (
                            <details className="mt-1">
                                <summary className="text-xs text-surface-500 cursor-pointer hover:text-surface-400">
                                    View raw output
                                </summary>
                                <pre className="mt-2 p-3 bg-surface-900 rounded-lg text-xs text-surface-400 overflow-x-auto whitespace-pre-wrap max-h-40 border border-surface-700/50">
                                    {event.raw_output}
                                </pre>
                            </details>
                        )}
                    </div>
                    <span className="text-xs text-surface-500 whitespace-nowrap flex-shrink-0">
                        {new Date(event.timestamp).toLocaleTimeString('en-US', {
                            hour: '2-digit', minute: '2-digit', second: '2-digit'
                        })}
                    </span>
                </div>
            ))}
        </div>
    )
}
