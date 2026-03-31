export const options = {
  vus: 100,
  duration: '30s',
};

export default function () {
  const res = http.post(
    `${BASE_URL}/room/${ROOM_ID}/messages`,
    JSON.stringify({ content: 'SPAM', type: 'text' }),
    headers
  );

  check(res, {
    'allowed or rate limited': (r) =>
      r.status === 200 || r.status === 201 || r.status === 429,
  });
}
