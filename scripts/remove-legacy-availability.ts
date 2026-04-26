import connectDB from '../app/api/lib/mongodb';
import Part from '../app/api/models/Part';

const removeLegacyAvailabilityField = async () => {
  try {
    console.log('Connecting to database...');
    await connectDB();
    console.log('Database connected.');

    console.log('Searching for documents with legacy "availabilityFree" field...');
    
    const filter = {
      availabilityFree: { $exists: true }
    };

    const count = await Part.countDocuments(filter);

    if (count === 0) {
      console.log('No documents with the "availabilityFree" field found. Nothing to do.');
      return;
    }

    console.log(`Found ${count} documents with the "availabilityFree" field. Removing it now...`);

    const updateResult = await Part.updateMany(
      filter,
      { $unset: { availabilityFree: "" } }
    );

    console.log('Update operation finished.');
    console.log(`- Documents scanned: ${updateResult.matchedCount}`);
    console.log(`- Documents modified: ${updateResult.modifiedCount}`);

    if (updateResult.modifiedCount === count) {
      console.log('Successfully removed the "availabilityFree" field from all relevant documents.');
    } else {
      console.warn('Warning: The number of modified documents does not match the count. Please check the database.');
    }

  } catch (error) {
    console.error('An error occurred during the script execution:', error);
  } finally {
    // Mongoose connection is handled by the imported connectDB, which manages a singleton connection.
    // We don't explicitly close it here to allow the script to exit naturally.
    console.log('Script finished.');
    process.exit(0);
  }
};

removeLegacyAvailabilityField(); 