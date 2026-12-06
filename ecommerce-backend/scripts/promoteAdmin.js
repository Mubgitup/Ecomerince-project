import readline from 'readline/promises';
import { stdin, stdout } from 'process';
import { sequelize, User } from '../models/index.js';
import { isValidEmail } from '../utils/validation.js';

const prompt = readline.createInterface({ input: stdin, output: stdout });

async function main() {
  try {
    await sequelize.authenticate();

    const enteredEmail = (await prompt.question('Email of the existing account to promote: '))
      .trim()
      .toLowerCase();
    if (!isValidEmail(enteredEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    const user = await User.findOne({ where: { email: enteredEmail } });
    if (!user) {
      throw new Error('No account exists with that email. Use `npm run create-admin` to create a new administrator.');
    }
    if (user.role === 'admin') {
      console.log(`This account is already an administrator: ${user.email} (id: ${user.id}).`);
      return;
    }
    if (user.accountStatus !== 'active') {
      throw new Error('This account is suspended. Activate it through your normal account process before promotion.');
    }

    const confirmation = (await prompt.question(`Type ${enteredEmail} to confirm promotion: `)).trim().toLowerCase();
    if (confirmation !== enteredEmail) {
      throw new Error('Confirmation did not match. No account was changed.');
    }

    const [updatedCount] = await User.update(
      { role: 'admin' },
      {
        where: {
          id: user.id,
          email: enteredEmail,
          role: 'customer',
          accountStatus: 'active'
        }
      }
    );

    if (updatedCount !== 1) {
      throw new Error('The account changed while promotion was in progress. No role was updated.');
    }

    console.log(`Administrator access granted to ${enteredEmail} (id: ${user.id}).`);
    console.log('The account password was not changed. Sign in again to create a fresh session.');
  } finally {
    prompt.close();
    await sequelize.close();
  }
}

main().catch((error) => {
  console.error('Administrator promotion failed:', error.message);
  process.exitCode = 1;
});
