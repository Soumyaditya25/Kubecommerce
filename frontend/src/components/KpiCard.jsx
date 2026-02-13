export default function KpiCard({ title, value, icon, color, subtitle }) {
    const colorMap = {
        indigo: 'from-primary-600/20 to-primary-900/10 border-primary-500/30',
        emerald: 'from-emerald-600/20 to-emerald-900/10 border-emerald-500/30',
        amber: 'from-amber-600/20 to-amber-900/10 border-amber-500/30',
        red: 'from-red-600/20 to-red-900/10 border-red-500/30',
    }

    const iconColorMap = {
        indigo: 'from-primary-500 to-primary-600',
        emerald: 'from-emerald-500 to-emerald-600',
        amber: 'from-amber-500 to-amber-600',
        red: 'from-red-500 to-red-600',
    }

    const textColorMap = {
        indigo: 'text-primary-400',
        emerald: 'text-emerald-400',
        amber: 'text-amber-400',
        red: 'text-red-400',
    }

    return (
        <div className={`glass-card p-6 bg-gradient-to-br ${colorMap[color]} animate-fade-in`}>
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-sm font-medium text-surface-400 mb-1">{title}</p>
                    <p className={`text-3xl font-bold ${textColorMap[color]}`}>{value}</p>
                    {subtitle && (
                        <p className="text-xs text-surface-500 mt-1">{subtitle}</p>
                    )}
                </div>
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${iconColorMap[color]} flex items-center justify-center shadow-lg`}>
                    {icon}
                </div>
            </div>
        </div>
    )
}
