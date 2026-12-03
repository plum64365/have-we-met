import type { ReactNode } from 'react'

/** A calm full-screen message: icon, title, optional line of text. */
export function Message({ icon, iconClass, title, body, children }: { icon?: ReactNode; iconClass?: string; title: string; body?: string; children?: ReactNode }) {
  return (
    <section className="message" role="status">
      {icon && <div className={iconClass ? `message-icon ${iconClass}` : 'message-icon'}>{icon}</div>}
      <h1>{title}</h1>
      {body && <p>{body}</p>}
      {children}
    </section>
  )
}
