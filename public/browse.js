const search = document.querySelector('.search');
const plain = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
const cards = [...document.querySelectorAll('.card')].map((card) => [
  card,
  plain(card.querySelector('h2').textContent + ' ' + card.querySelector('p').textContent),
]);
if (cards.length) {
  search.hidden = false;
  search.oninput = (event) => {
    const query = plain(event.target.value.trim());
    for (const [card, text] of cards) card.hidden = !text.includes(query);
    document.querySelector('.empty').hidden = cards.some(([card]) => !card.hidden);
  };
}
