const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/deals_on_wheels';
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
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    console.error('Please configure a valid MONGO_URI in your Render Environment Variables (e.g. from MongoDB Atlas). Server remaining active...');
  }
};


module.exports = connectDB;
