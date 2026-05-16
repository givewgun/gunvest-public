/**
 * Modal — reusable dialog overlay.
 *
 * Props:
 *   isOpen      – boolean (optional). When explicitly false, renders nothing.
 *                 Omit entirely if you control visibility with {condition && <Modal>}.
 *   title       – string
 *   onClose     – called when the ✕ button or backdrop is clicked
 *   onConfirm   – when provided, renders a footer with Confirm + Cancel buttons
 *   confirmText – label for the confirm button (default: "Confirm")
 *   cancelText  – label for the cancel button (default: "Cancel")
 *   children    – modal body content
 */
export default function Modal({
  isOpen,
  title,
  onClose,
  onConfirm,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  children,
}) {
  // Support both usage styles:
  //   1. {showModal && <Modal onClose={...}>}   — isOpen never passed, always render
  //   2. <Modal isOpen={showModal} onClose={...}> — use isOpen to gate rendering
  if (isOpen === false) return null;

  return (
    <div
      className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-card border border-border rounded-2xl p-6 w-[480px] max-w-[95vw] max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-bold text-base">{title}</h3>
          <button className="btn btn-ghost text-sm" onClick={onClose}>&#10005;</button>
        </div>

        {/* Body */}
        {children}

        {/* Footer — only rendered when onConfirm is provided */}
        {onConfirm && (
          <div className="flex gap-3 pt-4 mt-4 border-t border-border">
            <button
              type="button"
              onClick={onConfirm}
              className="btn btn-primary flex-1"
            >
              {confirmText}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost flex-1"
            >
              {cancelText}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
