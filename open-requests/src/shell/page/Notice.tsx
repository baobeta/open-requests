import type { PageView } from '../../core/pageView.ts'

type NoticeProps = { notice: PageView['notice']; onUndo: () => void; onDismiss: () => void }

export const Notice = ({ notice, onUndo, onDismiss }: NoticeProps) => (
  <div className="notice" role="status">
    {notice && (
      <div className="notice-content">
        <p>
          <strong>{notice.change}</strong>
          <span className="notice-question">{notice.question}</span>
        </p>
        <button type="button" onClick={onUndo}>
          Undo
        </button>
        <button type="button" onClick={onDismiss}>
          Dismiss
        </button>
      </div>
    )}
  </div>
)
