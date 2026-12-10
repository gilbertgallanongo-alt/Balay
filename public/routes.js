export function routeFor(role, path) {
  const page = path.split('/')[0];
  if (role === 'student') return ['dashboard','browse','listing','inquiries','rents','logout'].includes(page) ? path : 'dashboard';
  if (role === 'landlord') return ['dashboard','mine','edit','inquiries','rents','logout'].includes(page) ? path : 'dashboard';
  return path;
}
export function navFor(role) {
  if (role === 'student') return [['dashboard','Dashboard'],['browse','Find boarding house'],['inquiries','My inquiries'],['rents','Rent tracker'],['logout','Sign out']];
  if (role === 'landlord') return [['dashboard','Dashboard'],['mine','My listings'],['inquiries','Inquiries'],['rents','Rent management'],['logout','Sign out']];
  return [['home','Home'],['browse','Boarding houses'],['about','About'],['landlords','For landlords'],['login','Log in'],['register','Register']];
}
