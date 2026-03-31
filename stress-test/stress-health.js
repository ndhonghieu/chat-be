import http from 'k6/http';

export const options = {
  vus: 200,
  duration: '20s',
};

export default function () {
  http.get('http://localhost:4000/health');
  http.get('http://localhost:4000/health/ready');
  http.get('http://localhost:4000/health/live');
}
