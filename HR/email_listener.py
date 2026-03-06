"""
AI Manager — IMAP Email Listener
Runs in the background and polls a real email inbox for new client requests.
"""

import os
import imaplib
import email
from email.header import decode_header
import time
import requests
from dotenv import load_dotenv

# Load credentials from .env
load_dotenv()

IMAP_SERVER = os.getenv("IMAP_SERVER", "imap.gmail.com")
EMAIL_ACCOUNT = os.getenv("EMAIL_ACCOUNT")
EMAIL_PASSWORD = os.getenv("EMAIL_PASSWORD")

# The URL of our local Flask AI endpoint
PROCESS_ENDPOINT = "http://127.0.0.1:5000/api/email/process"


def clean_text(text):
    """Remove excessive whitespace from email body."""
    return " ".join(text.split())


def get_body(msg):
    """Extract plain text body from the email message."""
    if msg.is_multipart():
        for part in msg.walk():
            content_type = part.get_content_type()
            content_disposition = str(part.get("Content-Disposition"))
            if "attachment" not in content_disposition and content_type == "text/plain":
                try:
                    return part.get_payload(decode=True).decode()
                except:
                    pass
    else:
        if msg.get_content_type() == "text/plain":
            try:
                return msg.get_payload(decode=True).decode()
            except:
                pass
    return ""


def poll_emails():
    """Connect to IMAP and check for unread messages."""
    if not EMAIL_ACCOUNT or not EMAIL_PASSWORD:
        print("[EMAIL] Skipping real email integration (no .env configured).")
        return

    print(f"[EMAIL] Starting background IMAP listener for {EMAIL_ACCOUNT}...")

    while True:
        try:
            # Connect to the server
            mail = imaplib.IMAP4_SSL(IMAP_SERVER)
            mail.login(EMAIL_ACCOUNT, EMAIL_PASSWORD)
            mail.select("inbox")

            # Search for unread emails
            status, messages = mail.search(None, "UNSEEN")
            if status == "OK" and messages[0]:
                email_ids = messages[0].split()
                
                for email_id in email_ids:
                    # Fetch the email
                    _, msg_data = mail.fetch(email_id, "(RFC822)")
                    for response_part in msg_data:
                        if isinstance(response_part, tuple):
                            msg = email.message_from_bytes(response_part[1])
                            
                            # Decode subject
                            subject, encoding = decode_header(msg["Subject"])[0]
                            if isinstance(subject, bytes):
                                subject = subject.decode(encoding if encoding else "utf-8")
                                
                            # Extract sender address
                            sender = msg.get("From", "")
                            if "<" in sender and ">" in sender:
                                sender = sender.split("<")[1].split(">")[0]
                                
                            # Get body
                            body = get_body(msg)
                            body = clean_text(body)

                            print(f"[EMAIL] New email received from {sender}: {subject}")
                            
                            if body:
                                # Get Message-ID or fallback to subject+sender hash
                                msg_id = msg.get("Message-ID", "")
                                if not msg_id:
                                    import hashlib
                                    msg_id = hashlib.sha256(f"{sender}{subject}{body}".encode()).hexdigest()
                                    
                                import database
                                saved_id = database.add_inbox_email(msg_id, sender, subject, body)
                                if saved_id:
                                    print(f"[EMAIL] Success! Saved email #{saved_id} to history DB.")
                                else:
                                    print(f"[EMAIL] Email already exists in DB.")

                    # Mark as read implicitly by fetching, but forcing it just in case
                    mail.store(email_id, '+FLAGS', '\\Seen')

            # Logout and wait before next poll
            mail.logout()

        except imaplib.IMAP4.error as e:
            print(f"[EMAIL] IMAP Error (check your app password): {e}")
            time.sleep(300) # Sleep longer on auth error
        except Exception as e:
            print(f"[EMAIL] Error polling emails: {e}")

        # Poll every 30 seconds
        time.sleep(30)


if __name__ == "__main__":
    # If run directly as a script
    poll_emails()
