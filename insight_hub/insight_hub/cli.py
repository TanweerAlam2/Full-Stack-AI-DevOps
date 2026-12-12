import argparse
import sys

from .db import SessionLocal, init_db
from .importer import import_csv


def main() -> None:
    parser = argparse.ArgumentParser(prog="insight-hub")
    subparsers = parser.add_subparsers(dest="command", required=True)

    subparsers.add_parser("init-db")
    import_parser = subparsers.add_parser("import-csv")
    import_parser.add_argument("path")

    args = parser.parse_args()

    if args.command == "init-db":
        init_db()
        print("Database initialised.")
        return

    if args.command == "import-csv":
        init_db()
        with SessionLocal() as db:
            imported, errors = import_csv(db, args.path)
        print(f"Imported rows: {imported}")
        if errors:
            print("Rejected rows:")
            print("\n".join(errors))
            sys.exit(1)


if __name__ == "__main__":
    main()
