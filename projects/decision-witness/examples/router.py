def route(minutes):
    """Fictional customer support policy for the two-version example."""
    return "human" if minutes >= 20 else "bot"
