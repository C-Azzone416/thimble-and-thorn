/** The Close control for panels: one look and one name wherever it appears. */
export function CloseButton({ onClose, className }: { onClose: () => void; className?: string }) {
  return <button type="button" className={className ? `btn ${className}` : 'btn'} onClick={onClose}>Close</button>;
}
