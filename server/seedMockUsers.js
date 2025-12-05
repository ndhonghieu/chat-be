// D:\Booking\chatmvp\server\seedMockUsers.js
//file này sẽ tạo ra 3 người dùng mẫu (Tenant, Staff, Host) và hash password trước khi lưu vào MongoDB.
import 'dotenv/config'; // Đảm bảo tải biến môi trường

import { User } from './src/apps/models/User.js';
import { connectDB } from './src/config/db.js'; // Hàm kết nối DB
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const seedUsers = [
    {
        name: 'Tenant User',
        role: 'tenant',
    },
    {
        name: 'Staff A',
        role: 'staff',
        status: 'available',
        workday: [
            new Date('2025-12-01'),
            new Date('2025-12-02'),
            new Date('2025-12-04')
        ]
    },
    {
        name: 'Staff B',
        role: 'staff',
        status: 'busy',
        workday: [
            new Date('2025-12-02'),
            new Date('2025-12-05')
        ]
    },
    {
        name: 'Staff C',
        role: 'staff',
        status: 'available',
        workday: [
            new Date('2025-12-03'),
            new Date('2025-12-04')
        ]
    },
    {
        name: 'Host User',
        role: 'host',
    },
    {
        _id: new mongoose.Types.ObjectId('000000000000000000000000'),
        username: 'system',
        name: 'Chat bot',
        role: 'system',
    },
];

const seedDB = async () => {
    try {
        // 1. Kết nối đến Database
        await connectDB();
        console.log(' Connected to MongoDB for seeding.');

        // 2. Xóa dữ liệu cũ (Tùy chọn)
        await User.deleteMany({});
        console.log(' Deleted existing users.');

        // // 🔑 3. Hash mật khẩu cho tất cả người dùng trước khi Insert
        // const usersWithHashedPasswords = await Promise.all(
        //     seedUsers.map(async (user) => {
        //         // Tạo salt và hash mật khẩu
        //         const salt = await bcrypt.genSalt(10);
        //         const hashedPassword = await bcrypt.hash(user.password, salt);

        //         // Trả về đối tượng người dùng với mật khẩu đã hash
        //         return {
        //             ...user,
        //             password: hashedPassword,
        //         };
        //     })
        // );

        // 4. Insert dữ liệu mẫu đã hash
        const createdUsers = await User.insertMany(seedUsers);

        console.log(`\n Successfully seeded ${createdUsers.length} users!`);
        console.log('--- User Credentials ---');
        createdUsers.forEach(user => {
            console.log(`- ${user.role}: ${user.name} / password123`);
        });

    } catch (error) {
        console.error(' Error seeding data:', error);
    } finally {
        // 5. Đóng kết nối DB
        await mongoose.connection.close();
        console.log('\n MongoDB connection closed.');
    }
};

seedDB();