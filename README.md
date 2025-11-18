# Kiến trúc thư mục
```
📁 mvp-chat/
│
├── 📁 server/               # Backend module
│   └── 📁 src/
│       ├── 📁 apps/
│       │   ├── 📁 controllers/         # REST API logic
│       │   ├── 📁 models/              # Mongoose Schemas
│       │   │   ├── 📄 Message.js           
│       │   │   ├── 📄 Room.js              
│       │   │   └── 📄 User.js              
│       │   ├── 📁 middlewares/         # Auth & socket middleware
│       │   │   ├── 📄 auth.js                
│       │   │   └── 📄 socketAuth.js      
│       │   ├── 📁 sockets/             # Logic xử lý Socket.IO events
│       │   └── 📁 lib/                 # JWT, Redis, logger, helper
│       │  
│       ├── 📁 routes/                  # API routes
│       ├── 📁 config/                  # Config hệ thống: env, DB, socket
│       ├── 📁 public/                  # Upload/static files (image)
│       ├── 📄 app.js                   # Khởi tạo express app
│       └── 📄 server.js                # Entry chính - khởi chạy Socket.IO server + Redis adapter
│
└── 📁 client/              # Frontend module
    └── 📁 src/
        ├── 📁 components/          # Thành phần UI (chat input, message bubble,...)
        ├── 📁 pages/               # ChatPage, ConversationPage,...
        ├── 📁 contexts/            # SocketContext, AuthContext
        ├── 📁 services/            # Kết nối API + socket client
        ├── 📁 store/               # Quản lý state + logic
        ├── 📁 utils/               # Hàm tiện ích
        ├── 📁 assets/              # Icon, avatar, etc.
        └── 📄 index.jsx            # Entry React app - khởi tạo router + context


