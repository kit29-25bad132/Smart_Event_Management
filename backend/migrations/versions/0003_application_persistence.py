"""Add profiles, saved events, feedback, notifications and server tickets."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0003_application_persistence"
down_revision = "0002_knowledge_rag"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("full_name", sa.String(200)))
    op.add_column("users", sa.Column("phone", sa.String(32)))
    op.add_column("users", sa.Column("avatar_url", sa.String(2000)))
    uuid = postgresql.UUID(as_uuid=True)
    now = sa.DateTime(timezone=True)
    op.create_table("saved_events", sa.Column("id", uuid, primary_key=True), sa.Column("user_id", uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False), sa.Column("event_id", uuid, sa.ForeignKey("events.id", ondelete="CASCADE"), nullable=False), sa.Column("created_at", now, nullable=False), sa.UniqueConstraint("user_id", "event_id", name="uq_saved_event_user_event"))
    op.create_index("ix_saved_events_user_id", "saved_events", ["user_id"])
    op.create_index("ix_saved_events_event_id", "saved_events", ["event_id"])
    op.create_table("feedback", sa.Column("id", uuid, primary_key=True), sa.Column("user_id", uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False), sa.Column("event_id", uuid, sa.ForeignKey("events.id", ondelete="CASCADE"), nullable=False), sa.Column("overall_rating", sa.Integer(), nullable=False), sa.Column("organization_rating", sa.Integer(), nullable=False), sa.Column("venue_rating", sa.Integer(), nullable=False), sa.Column("comment", sa.Text(), nullable=False), sa.Column("reply", sa.Text()), sa.Column("created_at", now, nullable=False), sa.Column("updated_at", now, nullable=False), sa.UniqueConstraint("user_id", "event_id", name="uq_feedback_user_event"))
    op.create_index("ix_feedback_user_id", "feedback", ["user_id"])
    op.create_index("ix_feedback_event_id", "feedback", ["event_id"])
    op.create_table("notifications", sa.Column("id", uuid, primary_key=True), sa.Column("user_id", uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False), sa.Column("kind", sa.String(32), nullable=False), sa.Column("text", sa.String(500), nullable=False), sa.Column("href", sa.String(500)), sa.Column("read_at", now), sa.Column("created_at", now, nullable=False), sa.Column("updated_at", now, nullable=False))
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"])
    op.create_table("tickets", sa.Column("id", uuid, primary_key=True), sa.Column("registration_id", uuid, sa.ForeignKey("registrations.id", ondelete="CASCADE"), nullable=False, unique=True), sa.Column("public_code", sa.String(64), nullable=False, unique=True), sa.Column("created_at", now, nullable=False))
    op.create_index("ix_tickets_registration_id", "tickets", ["registration_id"])
    op.create_index("ix_tickets_public_code", "tickets", ["public_code"])
    op.create_table("attendance", sa.Column("id", uuid, primary_key=True), sa.Column("ticket_id", uuid, sa.ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False), sa.Column("checked_in_by", uuid, sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False), sa.Column("checked_in_at", now, nullable=False), sa.UniqueConstraint("ticket_id", name="uq_attendance_ticket"))
    op.create_index("ix_attendance_ticket_id", "attendance", ["ticket_id"])


def downgrade():
    op.drop_index("ix_attendance_ticket_id", table_name="attendance")
    op.drop_table("attendance")
    op.drop_index("ix_tickets_public_code", table_name="tickets")
    op.drop_index("ix_tickets_registration_id", table_name="tickets")
    op.drop_table("tickets")
    op.drop_index("ix_notifications_user_id", table_name="notifications")
    op.drop_table("notifications")
    op.drop_index("ix_feedback_event_id", table_name="feedback")
    op.drop_index("ix_feedback_user_id", table_name="feedback")
    op.drop_table("feedback")
    op.drop_index("ix_saved_events_event_id", table_name="saved_events")
    op.drop_index("ix_saved_events_user_id", table_name="saved_events")
    op.drop_table("saved_events")
    op.drop_column("users", "avatar_url")
    op.drop_column("users", "phone")
    op.drop_column("users", "full_name")
