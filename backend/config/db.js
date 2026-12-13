const mongoose = require('mongoose');

const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 5000;

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/deals_on_wheels';

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const conn = await mongoose.connect(mongoUri);
      console.log(`MongoDB Connected: ${conn.connection.host}`);

      // One-time migration: Convert legacy buyer and seller roles to user
      const User = require('../models/User');
      const migrated = await User.updateMany(
        { role: { $in: ['buyer', 'seller'] } },
        { $set: { role: 'user' } }
      );
      if (migrated.modifiedCount > 0) {
        console.log(`Migrated ${migrated.modifiedCount} legacy users to the unified 'user' role.`);
      }

      // Ensure default admin user exists (especially on fresh deployment)
      const adminEmail = (process.env.ADMIN_EMAIL || 'admin@dealsonwheels.com').toLowerCase();
      const adminPasswordRaw = process.env.ADMIN_PASSWORD || 'Password123';
      const adminExists = await User.findOne({ email: adminEmail });
      if (!adminExists) {
        const bcrypt = require('bcryptjs');
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(adminPasswordRaw, salt);
        await User.create({
          name: 'Marketplace Admin',
          email: adminEmail,
          phone: '9999999999',
          password: hashedPassword,
          role: 'admin',
          city: 'Mumbai',
          state: 'Maharashtra',
          accountStatus: 'active'
        });
        console.log(`Auto-seeded Admin user: ${adminEmail}`);
      }

      // Ensure default categories exist (especially important after production deployment)
      const Category = require('../models/Category');
      const catCount = await Category.countDocuments();
      if (catCount === 0) {
        const defaultCategories = [
          { name: 'Bike', description: 'Motorcycles, scooters, and cruise bikes' },
          { name: 'Car', description: 'Sedans, Hatchbacks, Coupes, and convertibles' },
          { name: 'Commercial Vehicle', description: 'Trucks, cargo vans, and loaders' },
          { name: 'Electric Vehicle', description: 'Battery electric passenger vehicles' },
          { name: 'SUV', description: 'Sports Utility Vehicles and crossovers' }
        ];
        await Category.insertMany(defaultCategories);
        console.log('Auto-seeded default vehicle categories.');
      }

      return;
    } catch (error) {
      console.error(`MongoDB Connection Error (attempt ${attempt}/${MAX_RETRIES}): ${error.message}`);
      if (attempt === MAX_RETRIES) {
        console.error('All MongoDB connection attempts failed. Please configure a valid MONGO_URI. Exiting process.');
        process.exit(1);
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
};


module.exports = connectDB;
