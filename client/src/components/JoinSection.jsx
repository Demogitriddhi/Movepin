import { Link } from "react-router-dom";

const JoinSection = () => {
  return (
    <section className="join">
      <div className="container join-inner">
        <h2>Join Now!</h2>
        <p>Get your Movepin QR today and never worry about a blocked driveway or a missed call again.</p>
        <Link to="/register-vehicle" className="btn btn-dark">
          Create My QR <span className="btn-arrow">➜</span>
        </Link>
      </div>
    </section>
  );
};

export default JoinSection;
