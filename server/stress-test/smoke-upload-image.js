import http from 'k6/http';
import { open } from 'k6/fs';

export default function () {
  const payload = {
    imageFile: http.file(open('./test.jpg', 'b'), 'test.jpg'),
  };

  http.post(
    'http://localhost:4000/api/chat/image/ROOM_CODE',
    payload,
    {
      headers: {
        Authorization: `Bearer ${JWT_TOKEN}`,
      },
    }
  );
}
