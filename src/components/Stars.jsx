export default function Stars({ rating, label = true }) {
  const rounded = Math.round(rating * 2) / 2;
  const icons = [];
  for (let index = 1; index <= 5; index += 1) {
    if (rounded >= index) icons.push('fa-solid fa-star');
    else if (rounded >= index - 0.5) icons.push('fa-solid fa-star-half-stroke');
    else icons.push('fa-regular fa-star');
  }
  return (
    <span className="stars" aria-label={label ? `${rating.toFixed(1)} out of 5 stars` : undefined}>
      {icons.map((icon, index) => (
        <i key={index} className={icon} aria-hidden="true" />
      ))}
    </span>
  );
}
