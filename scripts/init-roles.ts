import connectToDatabase from '../app/api/lib/mongodb';
import Role from '../app/api/models/Role';

const systemRoles = [
  {
    name: 'superadmin',
    displayName: 'Супер-адміністратор',
    description: 'Повний доступ до всіх функцій системи',
    isSystem: true,
    permissions: {
      catalog: true,
      cars: true,
      admin: true,
      users: true,
      reports: true,
      settings: true,
      profile: true,
      manageRoles: true,
      incoming: true,
      incomingEdit: true
    }
  },
  {
    name: 'admin',
    displayName: 'Адміністратор',
    description: 'Адміністратор системи з обмеженими правами',
    isSystem: true,
    permissions: {
      catalog: true,
      cars: true,
      admin: true,
      users: true,
      reports: true,
      settings: false,
      profile: true,
      manageRoles: false,
      incoming: true,
      incomingEdit: true
    }
  },
  {
    name: 'manager',
    displayName: 'Менеджер',
    description: 'Менеджер з доступом до каталогу та звітів',
    isSystem: true,
    permissions: {
      catalog: true,
      cars: true,
      admin: false,
      users: false,
      reports: true,
      settings: false,
      profile: true,
      manageRoles: false
    }
  },
  {
    name: 'owner',
    displayName: 'Власник',
    description: 'Власник бізнесу з повним доступом',
    isSystem: true,
    permissions: {
      catalog: true,
      cars: true,
      admin: true,
      users: true,
      reports: true,
      settings: true,
      profile: true,
      manageRoles: true,
      incoming: true,
      incomingEdit: true
    }
  }
];

async function initRoles() {
  try {
    await connectToDatabase();
    console.log('Підключено до бази даних');

    for (const roleData of systemRoles) {
      const existingRole = await Role.findOne({ name: roleData.name });
      
      if (existingRole) {
        console.log(`Роль "${roleData.displayName}" вже існує`);
        // Оновлюємо існуючу роль
        await Role.findOneAndUpdate(
          { name: roleData.name },
          roleData,
          { new: true }
        );
        console.log(`Роль "${roleData.displayName}" оновлена`);
      } else {
        const role = new Role(roleData);
        await role.save();
        console.log(`Роль "${roleData.displayName}" створена`);
      }
    }

    console.log('Ініціалізація ролей завершена');
    process.exit(0);
  } catch (error) {
    console.error('Помилка ініціалізації ролей:', error);
    process.exit(1);
  }
}

initRoles();
