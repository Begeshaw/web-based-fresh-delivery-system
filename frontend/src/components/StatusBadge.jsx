import { getBadgeClass } from '../utils/formatters';

export default function StatusBadge({ status }) {
    const label = String(status || 'unknown').replace(/_/g, ' ');
    return <span className={getBadgeClass(status)}>{label}</span>;
}
