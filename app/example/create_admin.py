import bcrypt
import psycopg2
from psycopg2.extras import RealDictCursor

def create_admin(username, email, password):
    """
    Create a new admin user in the database.

    Args:
        username (str): Admin username.
        email (str): Admin email address.
        password (str): Plaintext password to hash and store.

    Returns:
        dict: Details of the created admin or error message.
    """
    try:
        # Hash the password using bcrypt
        hashed_password = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

        # Connect to the PostgreSQL database
        conn = psycopg2.connect(
            dbname="hime_ehr",
            user="postgres",
            password="masuksurga",  # Replace with your actual password
            host="localhost",
            port="5432"
        )
        cursor = conn.cursor(cursor_factory=RealDictCursor)

        # Insert the admin record
        insert_query = """
        INSERT INTO administration (admin_id, admin_username, email_address, password_hash)
        VALUES (gen_random_uuid(), %s, %s, %s)
        RETURNING admin_id, admin_username, email_address, created_at;
        """
        cursor.execute(insert_query, (username, email, hashed_password))
        admin = cursor.fetchone()

        # Commit the transaction
        conn.commit()

        return {
            "success": True,
            "message": "Admin created successfully",
            "admin": admin
        }

    except Exception as e:
        if conn:
            conn.rollback()
        return {
            "success": False,
            "error": str(e)
        }

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

if __name__ == "__main__":
    import argparse

    # Parse command-line arguments
    parser = argparse.ArgumentParser(description="Create a new admin user.")
    parser.add_argument("--username", required=True, help="Admin username")
    parser.add_argument("--email", required=True, help="Admin email address")
    parser.add_argument("--password", required=True, help="Admin password")

    args = parser.parse_args()

    # Create the admin
    result = create_admin(args.username, args.email, args.password)

    if result["success"]:
        print("✅ Admin created successfully:")
        print(result["admin"])
    else:
        print("❌ Failed to create admin:")
        print(result["error"])