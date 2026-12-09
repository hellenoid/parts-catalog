import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Group from '../../models/Group';
import { getRequestAuthor } from '../../lib/report-author';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    const { groups } = body;
    const author = await getRequestAuthor(request);
    
    if (!groups || !Array.isArray(groups)) {
      return NextResponse.json(
        { error: 'Invalid groups data' },
        { status: 400 }
      );
    }
    
    
    let importedCount = 0;
    let skippedCount = 0;
    
    for (const groupData of groups) {
      try {
        // Перевіряємо чи група вже існує
        const existingGroup = await Group.findOne({
          $or: [
            { nameUA: groupData.nameUA },
            { nameRU: groupData.nameRU }
          ]
        });
        
        if (existingGroup) {
          skippedCount++;
          continue;
        }
        
        const group = new Group({ ...groupData, ...author });
        await group.save();
        
        importedCount++;
        
      } catch (error) {
        skippedCount++;
      }
    }
    
    
    return NextResponse.json({
      success: true,
      imported: importedCount,
      skipped: skippedCount,
      total: groups.length
    });
    
  } catch (error) {
    return NextResponse.json(
      { 
        success: false,
        error: error instanceof Error ? error.message : 'Failed to import groups' 
      },
      { status: 500 }
    );
  }
}
