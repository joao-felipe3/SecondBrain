import type { GroceryAisle } from '~/features/home/kitchen.types';

/** Os produtos de cada setor, desenhados de pé sobre a linha y = 0, de -27 a 27 de largura. */
export const GOODS: Record<GroceryAisle, string> = {
  produce:
    '<path d="M-20 0C-26-10-20-20-14-22C-12-16-8-12-9 0zM-15 0C-16-12-10-24-4-25C-3-16-2-8-5 0z" fill="#5f9a4c"/><path d="M-8 2C-9-9-3-17 3-17C9-17 13-9 11 2z" fill="#7cb356"/><path d="M1 2C0-5 1-11 3-16M-4 0C-4-6-3-9-1-12M7 0C7-6 6-9 5-12" fill="none" stroke="#3f7f3c" stroke-width="1.4" stroke-linecap="round"/><path d="M9 2L17-13C20-15 24-12 23-9L17 2z" fill="#e5832c"/><path d="M19-13C18-19 21-23 22-24M21-13C23-18 26-20 28-20" fill="none" stroke="#4f8a3e" stroke-width="2.4" stroke-linecap="round"/><circle cx="-19" cy="-2" r="6" fill="#d8432a"/>',
  meat: '<path d="M-24 0C-25-12-13-19-3-17C7-15 7-7 2 0z" fill="#c9503c"/><path d="M-19-2C-18-10-11-14-5-13" fill="none" stroke="#f3c9b4" stroke-width="2.6" stroke-linecap="round"/><circle cx="-5" cy="-7" r="3.6" fill="#fff3dc"/><path d="M2 2C0-8 8-16 16-14C24-12 25-2 19 2z" fill="#d99a4e"/><path d="M18-13L24-21" stroke="#3a1d0b" stroke-width="6" stroke-linecap="round"/><path d="M18-13L24-21" stroke="#fff3dc" stroke-width="3.4" stroke-linecap="round"/><path d="M7-6C9-9 12-10 14-10" fill="none" stroke="#f0c88c" stroke-width="2" stroke-linecap="round"/>',
  dairy:
    '<path d="M-22 2V-13L-18-19V-25H-8V-19L-4-13V2z" fill="#f4f1e6"/><path d="M-22-9H-4V-2H-22z" fill="#7fa3c4"/><path d="M-19-27H-7V-23H-19z" fill="#b55a3a"/><path d="M-1 2V-7L22-16C26-12 26-7 25 2z" fill="#f0c045"/><path d="M-1-6H25"/><circle cx="6" cy="-2" r="2" fill="#c9922a"/><circle cx="16" cy="-1" r="2.6" fill="#c9922a"/>',
  pantry:
    '<path d="M-23 2C-27-6-22-12-17-14L-20-20H-7L-10-14C-4-11-2-5-4 2z" fill="#e6d0a0"/><path d="M-18-14H-9" stroke="#a3200f" stroke-width="2.6" stroke-linecap="round"/><path d="M-17-5h8M-16-1h6" stroke="#a67e48" stroke-width="1.6" stroke-linecap="round"/><path d="M1 2V-15H21V2z" fill="#d98a3a"/><path d="M0-21H22V-15H0z" fill="#8a5f2c"/><path d="M4-10H18V-3H4z" fill="#fff3dc"/>',
  bakery:
    '<path d="M-24 2L-14-20C-11-26-3-24-4-17L-8 2z" fill="#d99a4e"/><path d="M-15-13l7 3M-18-6l8 3" stroke="#8d5420" stroke-width="1.8" stroke-linecap="round"/><path d="M-6 2C-8-11 0-16 9-16C20-16 26-9 24 2z" fill="#c9803c"/><path d="M0-7l5-5M8-6l5-6M16-5l4-5" stroke="#f2cf97" stroke-width="2.2" stroke-linecap="round"/>',
  frozen:
    '<path d="M-25 2V-14H-7V2z" fill="#bcd9e6"/><path d="M-25-14L-20-20H-2L-7-14z" fill="#e3f1f6"/><path d="M-7-14L-2-20V-4L-7 2z" fill="#93bccd"/><path d="M-16-11V-1M-20.500-8.500l9 5M-20.500-3.500l9-5" fill="none" stroke="#fff" stroke-width="1.800" stroke-linecap="round"/><path d="M3 2V-15C3-25 21-25 21-15V2z" fill="#d86a5a"/><path d="M8-3V-14M16-3V-14" fill="none" stroke="#f0b0a0" stroke-width="2.200" stroke-linecap="round"/>',
  other:
    '<path d="M-22 2V-12C-22-16-18-17-18-20V-22H-9V-20C-9-17-5-16-5-12V2z" fill="#6fa08a"/><path d="M-19-27H-8V-22H-19z" fill="#8a5f2c"/><path d="M-19-10H-8V-2H-19z" fill="#fff3dc"/><path d="M0 2V-13H23V2z" fill="#e0b04a"/><path d="M0-13L4-19H19L23-13z" fill="#f0cf80"/><path d="M6-9H17V-3H6z" fill="#b5503c"/>',
};
