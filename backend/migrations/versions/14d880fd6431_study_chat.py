"""Keep personal study conversations separate from document tutoring."""
from alembic import op
import sqlalchemy as sa

revision = "14d880fd6431"
down_revision = "9bf547ac01d2"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "study_turns",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("at", sa.Float, index=True),
        sa.Column("user", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"),
                  nullable=False, index=True),
        sa.Column("info", sa.JSON),
    )


def downgrade():
    op.drop_table("study_turns")
