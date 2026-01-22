const mongoose = require('mongoose');

const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGODB_URI, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });

        console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error(`❌ MongoDB Connection Error: ${error.message}`);
        console.error(`\n⚠️  IMPORTANT: Please whitelist your IP in MongoDB Atlas`);
        console.error(`   Visit: https://cloud.mongodb.com/ → Network Access → Add IP Address\n`);
        // Don't exit - let server run so you can whitelist IP
        // process.exit(1);
    }
};

module.exports = connectDB;
