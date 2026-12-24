"""Usage: python manage_users.py add EMAIL hr|employee | remove EMAIL | list"""
import getpass, json, sys
from auth import load_users, make_user
from config import settings

cmd, *args = sys.argv[1:] or ["help"]
users = load_users()
if cmd == "add" and len(args) == 2 and args[1] in ("hr", "employee"):
    password = getpass.getpass("Password (at least 10 characters): ")
    if len(password) < 10:
        sys.exit("Too short. Nothing saved.")
    users[args[0].strip().lower()] = {**make_user(password), "role": args[1]}
elif cmd == "remove" and len(args) == 1:
    users.pop(args[0].strip().lower(), None)
elif cmd == "list":
    for email, u in users.items():
        print(email, u["role"])
    sys.exit()
else:
    sys.exit(__doc__)
settings.users_file.parent.mkdir(parents=True, exist_ok=True)
settings.users_file.write_text(json.dumps(users, indent=2))
print("Done.")
