import readline from 'readline';
import bcrypt from 'bcryptjs';
import { sequelize, User } from '../models/index.js';
import { ensureRbacSeeded, resolveRoleId } from '../services/rbacService.js';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const [key, val] = arg.slice(2).split('=');
      if (val !== undefined) {
        args[key] = val;
      } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        args[key] = argv[i + 1];
        i++;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

function promptInput(rl, question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer));
  });
}

function promptPassword(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      let data = '';
      stdin.setEncoding('utf8');
      stdin.on('data', (chunk) => { data += chunk; });
      stdin.on('end', () => resolve(data.trim()));
      return;
    }

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let password = '';

    const onData = (ch) => {
      if (ch === '\n' || ch === '\r' || ch === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(password);
      } else if (ch === '\u0003') {
        process.exit(1);
      } else if (ch === '\u007f' || ch === '\b') {
        if (password.length > 0) {
          password = password.slice(0, -1);
        }
      } else {
        password += ch;
      }
    };

    stdin.on('data', onData);
  });
}

function validatePasswordStrength(password) {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must contain uppercase, lowercase, and numeric characters.';
  }
  return null;
}

async function main() {
  const args = parseArgs(process.argv);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    await sequelize.authenticate();
    await sequelize.sync();
    await ensureRbacSeeded();

    let fullName = args.name ? String(args.name).trim() : '';
    let email = args.email ? String(args.email).trim().toLowerCase() : '';
    let password = process.env.ADMIN_SETUP_PASSWORD || '';

    if (!fullName) {
      fullName = (await promptInput(rl, 'Admin Full Name: ')).trim();
    }
    if (!email) {
      email = (await promptInput(rl, 'Admin Email: ')).trim().toLowerCase();
    }

    rl.close();

    if (!fullName || fullName.length < 2) {
      throw new Error('Full name must be at least 2 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Please provide a valid email address.');
    }

    const existing = await User.findOne({ where: { email } });
    if (existing) {
      throw new Error(`An account with email ${email} already exists (role: ${existing.role}).`);
    }

    if (!password) {
      password = await promptPassword('Admin Password (min 8 chars, upper+lower+digit): ');
      const confirm = await promptPassword('Confirm Admin Password: ');
      if (password !== confirm) {
        throw new Error('Passwords do not match.');
      }
    }

    const pwError = validatePasswordStrength(password);
    if (pwError) {
      throw new Error(pwError);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const superAdminRoleId = await resolveRoleId('super_admin');
    const admin = await User.create({
      fullName,
      email,
      passwordHash,
      role: 'super_admin',
      roleId: superAdminRoleId,
      accountStatus: 'active'
    });

    console.log(`Super Admin account created successfully for ${admin.email} (id: ${admin.id}).`);
    process.exit(0);
  } catch (err) {
    rl.close();
    console.error('Admin creation failed:', err.message);
    process.exit(1);
  }
}

main();
