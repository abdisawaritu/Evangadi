// Common passwords refused for NEW accounts (compared without regard to case).
// Existing accounts are never checked against this list. It is a small starter
// list, not a breach database. Entries shorter than the minimum length are
// unnecessary because the length rule already rejects them.
const COMMON_PASSWORDS = `
password password1 password12 password123 password1234 password! password1!
passw0rd p@ssword p@ssw0rd p@ssw0rd1 pa55word pa55w0rd passpass
12345678 123456789 1234567890 12341234 11111111 00000000 88888888 99999999
87654321 123123123 12121212 11223344 1q2w3e4r 1q2w3e4r5t 1qaz2wsx qazwsxedc
qwertyui qwertyuiop qwerty123 qwerty1234 qwerty12 asdfghjk asdfghjkl zxcvbnm123
abcd1234 abc12345 abc123456 a1b2c3d4 aaaaaaaa abcdefgh abcdefg1
iloveyou iloveyou1 iloveyou2 sunshine sunshine1 princess princess1 football
football1 baseball baseball1 basketball superman superman1 batman123 starwars
whatever trustno1 letmein1 letmein123 welcome1 welcome123 monkey123 dragon123
master123 shadow123 michael1 jennifer jessica1 computer computer1 internet
admin123 admin1234 admin@123 administrator root1234 changeme changeme1
default1 secret123 test1234 testtest guest123 user1234 hello123 freedom1
liverpool chelsea1 arsenal1 samsung1 google123 facebook1 linkedin1
evangadi evangadi1 evangadi12 evangadi123 evangadi@123 evangadiforum
ethiopia ethiopia1 ethiopia123 addisababa
`;

const blocked = new Set(COMMON_PASSWORDS.split(/\s+/).filter(Boolean));

export const isBlockedPassword = (password) =>
  blocked.has(String(password).toLowerCase());
