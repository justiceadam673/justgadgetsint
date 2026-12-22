interface Props { cards: { title: string; text: string }[] }

/** Large cards that stack on top of each other as the visitor scrolls. Without scroll animation they simply follow one another. */
export function Deck({ cards }: Props) {
  return (
    <ul className="deck" style={{ '--cards': cards.length } as React.CSSProperties}>
      {cards.map((card, i) => (
        <li key={card.title} style={{ '--i': i } as React.CSSProperties}>
          <div className="deck-card"><h3>{card.title}</h3><p>{card.text}</p></div>
        </li>
      ))}
    </ul>
  )
}
