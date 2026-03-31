import http from 'k6/http';
import { sleep, check } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 50 },   // ramp-up
    { duration: '1m', target: 200 },    // stress
    { duration: '30s', target: 0 },     // ramp-down
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'], // <1% lỗi
    http_req_duration: ['p(95)<1000'], // 95% < 1s
  },
};

const BASE_URL = 'http://localhost:4000/api/chat';
const JWT_TOKEN = 'YOUR_JWT_TOKEN';
const ROOM_ID = 'ROOM_ID';
const USER_ID = 'USER_ID';

const headers = {
  headers: {
    Authorization: `Bearer ${JWT_TOKEN}`,
    'Content-Type': 'application/json',
  },
};

export default function () {
  // Create message
  const createMsg = http.post(
    `${BASE_URL}/room/${ROOM_ID}/messages`,
    JSON.stringify({
      content: 'Stress test message',
      type: 'text',
    }),
    headers
  );

  check(createMsg, {
    'create message status 200/201': (r) => r.status === 200 || r.status === 201,
  });

  // Get messages
  const getMessages = http.get(
    `${BASE_URL}/room/${ROOM_ID}/messages?page=1&limit=20`,
    headers
  );

  check(getMessages, {
    'get messages status 200': (r) => r.status === 200,
  });

  // Get conversations
  const getConversations = http.get(
    `${BASE_URL}/conversations/${USER_ID}`,
    headers
  );

  check(getConversations, {
    'get conversations status 200': (r) => r.status === 200,
  });

  sleep(1);
}
