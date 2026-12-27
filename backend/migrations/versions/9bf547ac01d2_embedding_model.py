"""Track each document's embedding space. Existing vectors stay unlabelled."""
from alembic import op
import sqlalchemy as sa

revision = "9bf547ac01d2"
down_revision = "664107e1c204"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("documents", sa.Column("embedding_model", sa.String(200), nullable=True))


def downgrade():
    op.drop_column("documents", "embedding_model")
