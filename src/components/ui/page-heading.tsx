export function PageHeading({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <header className="ui-heading">
      <div>
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
      {children}
    </header>
  )
}
